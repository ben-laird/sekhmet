import { Err, Ok, type Result } from "@sekhmet/enum/result/mini";
import { z } from "zod";

/**
 * A package whose current version has no git tag yet, as `dv` reports it.
 */
export interface AwaitingRelease {
	/** Package name, e.g. `@sekhmet/enum`. */
	package: string;
	/** The version to release. */
	version: string;
	/** The tag `dv release` mints for it. */
	tag: string;
	/** The package's CHANGELOG section for this version (may be empty). */
	releaseNotes: string;
}

/**
 * The slice of `dv status --json` (dv 0.11, `urn:dv:schema:v1:plan`) the
 * release driver reads.
 */
export interface StatusPlan {
	/** Packages with pending Records, i.e. what `dv version` will bump. */
	pending: { package: string }[];
	/** Packages whose current version is untagged. */
	awaitingRelease: AwaitingRelease[];
}

/**
 * One package's `release` op outcome.
 */
export interface ReleaseOutcome {
	/** Package name. */
	package: string;
	/** The tag released. */
	tag: string;
	/** Whether the package is on JSR at that version. */
	ok: boolean;
	/** True when this run uploaded it. */
	published?: boolean | undefined;
	/** True when JSR already had the version, so there was nothing to upload. */
	skipped?: boolean | undefined;
}

/**
 * A package dv tracks, with the version its manifest holds.
 */
export interface TrackedPackage {
	/** Package name. */
	package: string;
	/** The manifest's current version (the one just released). */
	currentVersion: string;
	/** Package directory, relative to the repo root. */
	path: string;
}

/**
 * The slice of `dv release --json` (dv 0.11,
 * `urn:dv:schema:v1:release-result`) the release driver reads.
 */
export interface ReleaseResult {
	/**
	 * The executed plan. `awaitingRelease` is computed from tags, so a
	 * `--force` run, whose tags all exist, has none.
	 */
	plan: { awaitingRelease: AwaitingRelease[]; tracked: TrackedPackage[] };
	/** Tags this run created. */
	mintedTagNames: string[];
	/** Per-package publish outcomes, in publish order. */
	releaseOpOutcomes: ReleaseOutcome[];
}

const awaitingReleaseSchema = z.object({
	package: z.string(),
	version: z.string(),
	tag: z.string(),
	releaseNotes: z.string(),
});

const statusPlanSchema: z.ZodType<StatusPlan> = z.object({
	schema: z.literal("urn:dv:schema:v1:plan"),
	pending: z.array(z.object({ package: z.string() })),
	awaitingRelease: z.array(awaitingReleaseSchema),
});

const releaseResultSchema: z.ZodType<ReleaseResult> = z.object({
	schema: z.literal("urn:dv:schema:v1:release-result"),
	plan: z.object({
		awaitingRelease: z.array(awaitingReleaseSchema),
		tracked: z.array(
			z.object({
				package: z.string(),
				currentVersion: z.string(),
				path: z.string(),
			}),
		),
	}),
	mintedTagNames: z.array(z.string()),
	releaseOpOutcomes: z.array(
		z.object({
			package: z.string(),
			tag: z.string(),
			ok: z.boolean(),
			published: z.boolean().optional(),
			skipped: z.boolean().optional(),
		}),
	),
});

function parseJson<T>({
	text,
	schema,
}: {
	text: string;
	schema: z.ZodType<T>;
}): Result<T, string> {
	let value: unknown;
	try {
		value = JSON.parse(text);
	} catch (caught: unknown) {
		return Err(caught instanceof Error ? caught.message : String(caught));
	}
	const parsed = schema.safeParse(value);
	return parsed.success ? Ok(parsed.data) : Err(z.prettifyError(parsed.error));
}

/**
 * Parses `dv status --json` output.
 *
 * @param text The command's stdout.
 * @returns The plan, or why it did not match dv 0.11's contract.
 */
export function parseStatusPlan(text: string): Result<StatusPlan, string> {
	return parseJson({ text, schema: statusPlanSchema });
}

/**
 * Parses `dv release --json` output.
 *
 * @param text The command's stdout.
 * @returns The result, or why it did not match dv 0.11's contract.
 */
export function parseReleaseResult(
	text: string,
): Result<ReleaseResult, string> {
	return parseJson({ text, schema: releaseResultSchema });
}

/**
 * Which `dv` commands a release run needs.
 */
export interface ReleaseSteps {
	/** Run `dv version` (and push the bump) because Records are pending. */
	version: boolean;
	/** Run `dv release` because something is, or will be, untagged. */
	release: boolean;
}

/**
 * Decides the release run from the pending plan.
 *
 * `dv release` is needed whenever a version is untagged, not only after a
 * bump: the first publish cuts every package's existing manifest version
 * with no Record at all, and a run that bumped but failed before tagging is
 * finished by the next one.
 *
 * @param args.status The plan captured before anything ran.
 * @param args.force Whether recovery was requested (`dv release --force`).
 * @returns The steps to run.
 */
export function releaseSteps({
	status,
	force,
}: {
	status: StatusPlan;
	force: boolean;
}): ReleaseSteps {
	const version = status.pending.length > 0;
	return {
		version,
		release: version || status.awaitingRelease.length > 0 || force,
	};
}

/**
 * A GitHub Release to create.
 */
export interface GitHubRelease {
	/** The tag (also the release title). */
	tag: string;
	/** The release body. */
	notes: string;
}

/**
 * A package that a `dv release` run uploaded to JSR, or that a forced run
 * found there.
 */
export interface ReleasedPackage {
	/** Package name. */
	package: string;
	/** The released tag. */
	tag: string;
	/** The released version. */
	version: string;
	/** Package directory, relative to the repo root. */
	path: string;
}

function foundOnJsr({
	outcome,
	version,
}: {
	outcome: ReleaseOutcome;
	version: string;
}): boolean {
	return (
		outcome.ok &&
		outcome.skipped === true &&
		outcome.tag === `${outcome.package}@${version}`
	);
}

/**
 * Lists the packages a run released: release-op outcomes with
 * `published: true`, plus, on a forced run, the ones JSR already had at their
 * tag's version (`skipped: true`). A publish can reach JSR and still fail
 * afterwards, and the forced rerun then has nothing left to upload.
 *
 * Outcomes, not `plan.awaitingRelease`, are the source: the plan comes from
 * tags, which dv pushes even when a publish fails, so a `--force` recovery run
 * has an empty plan. A forced run has an outcome for every tracked package.
 *
 * @param args.result The `dv release --json` result.
 * @param args.force Whether the run was `dv release --force`.
 * @returns The released packages, in publish order.
 */
export function releasedPackages({
	result,
	force,
}: {
	result: ReleaseResult;
	force: boolean;
}): ReleasedPackage[] {
	const tracked = new Map(
		result.plan.tracked.map((entry) => [entry.package, entry]),
	);
	return result.releaseOpOutcomes.flatMap((outcome) => {
		const entry = tracked.get(outcome.package);
		if (entry === undefined) return [];
		const version = entry.currentVersion;
		const uploaded = outcome.ok && outcome.published === true;
		const recovered = force && foundOnJsr({ outcome, version });
		if (!uploaded && !recovered) return [];
		return [
			{
				package: outcome.package,
				tag: outcome.tag,
				version,
				path: entry.path,
			},
		];
	});
}

/**
 * Slices one version's body out of a Keep a Changelog file: the lines under
 * `## [<version>]` up to the next `## ` heading.
 *
 * @param args.changelog The CHANGELOG text.
 * @param args.version The version whose section to return.
 * @returns The trimmed section body, or `undefined` when absent or empty.
 */
export function changelogSection({
	changelog,
	version,
}: {
	changelog: string;
	version: string;
}): string | undefined {
	const lines = changelog.split("\n");
	const heading = `## [${version}]`;
	const start = lines.findIndex(
		(line) => line === heading || line.startsWith(`${heading} `),
	);
	if (start === -1) return undefined;
	const rest = lines.slice(start + 1);
	const end = rest.findIndex((line) => line.startsWith("## "));
	const body = (end === -1 ? rest : rest.slice(0, end)).join("\n").trim();
	return body.length > 0 ? body : undefined;
}

/**
 * Picks the GitHub Releases a `dv release` run should leave in place: one per
 * package it released (see {@linkcode releasedPackages}). Failed publishes get
 * none until a `--force` recovery run uploads them or finds them on JSR. Such a
 * run also lists packages that already have their Release, which the driver
 * leaves alone.
 *
 * Notes come from dv's `releaseNotes` when the plan carries them, else from
 * the version's section of the package CHANGELOG, else a one-line fallback.
 *
 * @param args.result The `dv release --json` result.
 * @param args.force Whether the run was `dv release --force`.
 * @param args.changelogs CHANGELOG text by package path, for the packages
 *   that have one.
 * @returns The Releases to create where missing, in publish order.
 */
export function gitHubReleases({
	result,
	force,
	changelogs,
}: {
	result: ReleaseResult;
	force: boolean;
	changelogs: ReadonlyMap<string, string>;
}): GitHubRelease[] {
	const planNotes = new Map(
		result.plan.awaitingRelease.map((entry) => [entry.tag, entry.releaseNotes]),
	);
	return releasedPackages({ result, force }).map(({ tag, version, path }) => {
		const fromPlan = planNotes.get(tag)?.trim();
		if (fromPlan !== undefined && fromPlan.length > 0) {
			return { tag, notes: fromPlan };
		}
		const changelog = changelogs.get(path);
		if (changelog === undefined) {
			return { tag, notes: `Release ${tag}.` };
		}
		const section = changelogSection({ changelog, version });
		return { tag, notes: section ?? `Release ${tag}.` };
	});
}

/**
 * Refuses to release unless HEAD is exactly the commit `main` points at on
 * the remote. A release pushes HEAD to main and publishes it, so running on
 * any other commit would ship unreviewed code; a main that moved since
 * checkout fails the run, and is left for the next one.
 *
 * @param args.head `git rev-parse HEAD` output.
 * @param args.lsRemote `git ls-remote origin refs/heads/main` output.
 * @returns Ok when HEAD is main's tip, else why not.
 */
export function checkOnMainTip({
	head,
	lsRemote,
}: {
	head: string;
	lsRemote: string;
}): Result<void, string> {
	const tip = lsRemote.trim().split(/\s+/)[0];
	if (tip === undefined || tip.length === 0) {
		return Err("origin has no main branch");
	}
	const commit = head.trim();
	return commit === tip
		? Ok(undefined)
		: Err(
				`HEAD ${commit} is not main's tip ${tip}; releases run only from main's tip, so run the workflow again if main moved`,
			);
}
