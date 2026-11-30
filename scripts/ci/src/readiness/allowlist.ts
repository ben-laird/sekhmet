import type { CheckId, Finding } from "./finding.ts";

/**
 * A known failure that does not fail the gate until its tracking issue is
 * done. An entry matches findings of its check at its file, and, when it
 * gives one, with exactly its message. An entry that matches nothing is
 * itself an error, so fixed failures leave the list.
 *
 * An entry with a `count` is a **ratchet**: it holds back exactly that many
 * findings. More fail the gate, so a file gains no new failures; fewer make
 * the entry stale until its count is lowered, so the record only tightens.
 * Ratchets live in `ratcheted.ts`, which `update-ratchet.ts` writes.
 */
export interface AllowlistEntry {
	/** The check the finding comes from */
	check: CheckId;
	/** Repo-relative file of the finding */
	file: string;
	/** The finding's exact message; omit to match every finding at `file` */
	message?: string;
	/** The issue that removes this entry, e.g. `#8` */
	until: `#${number}`;
	/** How many findings a ratchet holds back; omit to hold back every match */
	count?: number;
}

/**
 * The findings a run reports as errors, and those it reports as warnings
 * because an entry allowlists them.
 */
export interface Triage {
	/** Findings that fail the gate, including stale allowlist entries */
	errors: Finding[];
	/** Findings an allowlist entry holds back, with the issue it waits on */
	allowlisted: { finding: Finding; until: string }[];
}

/** The command that lowers ratchets to what a run finds. */
export const UPDATE_RATCHET =
	"deno run --allow-read --allow-write scripts/ci/src/readiness/update-ratchet.ts";

/**
 * Splits findings into errors and allowlisted warnings. Entries for a check
 * this run does not cover are ignored; an entry for a covered check that
 * matches no finding becomes an `allowlist` error at `allowlistPath`.
 *
 * A ratchet reports its findings together: one warning when there are
 * exactly its count, one error at their file when there are more, and an
 * `allowlist` error when there are fewer.
 */
export function triage({
	findings,
	allowlist,
	checks,
	allowlistPath,
}: {
	findings: readonly Finding[];
	allowlist: readonly AllowlistEntry[];
	checks: ReadonlySet<CheckId>;
	allowlistPath: string;
}): Triage {
	const entries = allowlist.filter((entry) => checks.has(entry.check));
	const held = new Map<AllowlistEntry, Finding[]>(
		entries.map((entry) => [entry, []]),
	);
	const result: Triage = { errors: [], allowlisted: [] };

	for (const finding of findings) {
		const entry = entries.find((candidate) =>
			matches({ entry: candidate, finding }),
		);
		if (entry === undefined) result.errors.push(finding);
		else held.get(entry)?.push(finding);
	}

	for (const [entry, matched] of held) {
		if (entry.count !== undefined) {
			result.allowlisted.push(...ratchetWarnings({ entry, matched }));
			result.errors.push(...ratchetErrors({ entry, matched, allowlistPath }));
		} else if (matched.length > 0) {
			for (const finding of matched) {
				result.allowlisted.push({ finding, until: entry.until });
			}
		} else {
			const what = entry.message === undefined ? "" : ` "${entry.message}"`;
			result.errors.push({
				check: "allowlist",
				file: allowlistPath,
				message: `stale entry: no ${entry.check} finding${what} at ${entry.file}; remove it (it was waiting on ${entry.until})`,
			});
		}
	}
	return result;
}

/** A ratchet that holds exactly its count: one warning for them all. */
function ratchetWarnings({
	entry,
	matched,
}: {
	entry: AllowlistEntry;
	matched: readonly Finding[];
}): Triage["allowlisted"] {
	if (matched.length !== entry.count) return [];
	const { check, file, until } = entry;
	const message = `${matched.length} held back by its ratchet`;
	return [{ finding: { check, file, message }, until }];
}

/**
 * A ratchet that holds more than its count fails at the file; one that holds
 * fewer is stale until its record is lowered.
 */
function ratchetErrors({
	entry,
	matched,
	allowlistPath,
}: {
	entry: AllowlistEntry;
	matched: readonly Finding[];
	allowlistPath: string;
}): Finding[] {
	const { check, file, count = 0 } = entry;
	const found = matched.length;
	if (found > count) {
		return [
			{
				check,
				file,
				message: `${found} findings, ${found - count} more than the ${count} its ratchet allows; fix the new ones (\`readiness.ts static --no-allowlist\` lists them all)`,
			},
		];
	}
	if (found < count) {
		const action = found === 0 ? "remove it" : `lower it to ${found}`;
		return [
			{
				check: "allowlist",
				file: allowlistPath,
				message: `stale ratchet: ${found} ${check} findings at ${file}, below its record of ${count}; ${action} (run \`${UPDATE_RATCHET}\`)`,
			},
		];
	}
	return [];
}

function matches({
	entry,
	finding,
}: {
	entry: AllowlistEntry;
	finding: Finding;
}): boolean {
	return (
		entry.check === finding.check &&
		entry.file === finding.file &&
		(entry.message === undefined || entry.message === finding.message)
	);
}
