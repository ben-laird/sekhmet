import {
	Err,
	isErr,
	Ok,
	type Result,
	unwrap,
	unwrapErr,
} from "@sekhmet/enum/result/mini";
import { parseStatusPlan, type ReleaseSteps, releaseSteps } from "./plan.ts";

/**
 * Runs `dv status --json`: its stdout, or why the command failed.
 */
export type DvStatus = () => Promise<Result<string, string>>;

/**
 * Asks dv what is pending and decides the release run from it.
 *
 * @param args.force Whether recovery was requested (`dv release --force`).
 * @param args.dvStatus Runs `dv status --json`.
 * @returns The steps to run, or why dv's answer could not be read.
 */
export async function planSteps({
	force,
	dvStatus,
}: {
	force: boolean;
	dvStatus: DvStatus;
}): Promise<Result<ReleaseSteps, string>> {
	const statusText = await dvStatus();
	if (isErr(statusText)) return Err(unwrapErr(statusText));
	const status = parseStatusPlan(unwrap(statusText));
	if (isErr(status)) {
		return Err(`unexpected dv status output: ${unwrapErr(status)}`);
	}
	return Ok(releaseSteps({ status: unwrap(status), force }));
}

/**
 * The read-only check `release.yml` runs before its gate: the
 * `release=true` or `release=false` line it appends to `$GITHUB_OUTPUT`.
 * A dv failure is an error, never `release=false`, so it fails the run
 * instead of skipping a release.
 *
 * @param args.force Whether recovery was requested (`dv release --force`).
 * @param args.dvStatus Runs `dv status --json`.
 * @returns The output line, or why dv's answer could not be read.
 */
export async function check({
	force,
	dvStatus,
}: {
	force: boolean;
	dvStatus: DvStatus;
}): Promise<Result<string, string>> {
	const steps = await planSteps({ force, dvStatus });
	if (isErr(steps)) return Err(unwrapErr(steps));
	return Ok(`release=${unwrap(steps).release}`);
}
