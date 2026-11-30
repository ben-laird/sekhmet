// deno-coverage-ignore-file
/**
 * Rewrites `ratcheted.ts` from a static readiness run: the I/O edge around
 * {@linkcode updateRatchet}. Every count drops to what the run finds and a
 * file at zero leaves the record; nothing is raised or added.
 *
 * Usage, from the repo root:
 *
 * ```sh
 * deno run --allow-read --allow-write scripts/ci/src/readiness/update-ratchet.ts
 * # Record a new check's failures from scratch, once, as it lands
 * deno run --allow-read --allow-write scripts/ci/src/readiness/update-ratchet.ts \
 *   --seed assertion-messages --until "#150"
 * ```
 *
 * @module
 */

import { parseArgs } from "@std/cli";
import { fromFileUrl, resolve } from "@std/path";
import { readWorkspaceFiles } from "@/src/workspace-files.ts";
import type { CheckId } from "./finding.ts";
import {
	ratchetRecords,
	renderRatchet,
	type Seed,
	updateRatchet,
} from "./ratchet.ts";
import { RATCHETED } from "./ratcheted.ts";
import { STATIC_CHECKS, staticFindings } from "./readiness.ts";

const USAGE =
	'Usage: update-ratchet.ts [--root <dir>] [--seed <check> --until "#<issue>"]';

/**
 * Updates the record and writes it next to this module.
 *
 * @param args - The command-line arguments
 * @returns The exit code: 0 when written, 2 on a usage error
 */
export async function main(args: string[]): Promise<number> {
	const {
		root: rootArg = Deno.cwd(),
		seed: seedArg,
		until,
	} = parseArgs(args, { string: ["root", "seed", "until"] });
	const seed = parseSeed({ check: seedArg, until });
	if (!seed.ok) {
		console.error(`${seed.error}\n${USAGE}`);
		return 2;
	}

	const files = await readWorkspaceFiles(resolve(rootArg));
	const records = updateRatchet({
		recorded: ratchetRecords(RATCHETED),
		findings: staticFindings(files),
		...(seed.value === undefined ? {} : { seed: seed.value }),
	});
	const path = fromFileUrl(new URL("./ratcheted.ts", import.meta.url));
	await Deno.writeTextFile(path, renderRatchet(records));
	for (const { check, counts } of records) {
		const values = Object.values(counts);
		const total = values.reduce((sum, count) => sum + count, 0);
		console.log(`${check}: ${total} finding(s) in ${values.length} file(s)`);
	}
	return 0;
}

function parseSeed({
	check,
	until,
}: {
	check: string | undefined;
	until: string | undefined;
}): { ok: true; value: Seed | undefined } | { ok: false; error: string } {
	if (check === undefined && until === undefined) {
		return { ok: true, value: undefined };
	}
	if (check === undefined || !isStaticCheck(check)) {
		return { ok: false, error: `--seed must name a static check` };
	}
	if (until === undefined || !isIssue(until)) {
		return { ok: false, error: `--until must be an issue such as "#150"` };
	}
	return { ok: true, value: { check, until } };
}

function isStaticCheck(check: string): check is CheckId {
	return [...STATIC_CHECKS].some((known) => known === check);
}

function isIssue(until: string): until is `#${number}` {
	return /^#\d+$/.test(until);
}

if (import.meta.main) {
	Deno.exit(await main(Deno.args));
}
