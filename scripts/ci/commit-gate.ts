// deno-coverage-ignore-file
/**
 * The commit gate's hook entry point, run by `.githooks/pre-commit` and
 * `.githooks/pre-merge-commit`: refuses a commit whose staged tree has no
 * green `deno task ci` run (see `src/green-run.ts`), or, when the gate exempts
 * it, whose staged markdown is badly formatted (see `src/staged-format.ts`).
 * `pre-merge-commit` passes `--merge`.
 *
 * @module
 */
import {
	greenMarkerPath,
	markdownWithCode,
	readGreenMarker,
	stagedPaths,
	stagedTree,
} from "./src/git.ts";
import { commitVerdict, isMarkdown, type Result } from "./src/green-run.ts";
import { stagedFormatRefusal } from "./src/staged-biome.ts";

/** Printed under a refusal for want of a green run. */
const EXEMPTION_HINT =
	'(markdown-only commits that touch no runnable code block are exempt; see "Commit gate" in CONTRIBUTING.md)';

/**
 * Decides on the commit git is making, and prints why when it is refused.
 *
 * @param args - The hook's arguments: `--merge` for a merge commit
 * @returns The hook's exit code: 0 lets the commit through
 */
export async function main(args: readonly string[]): Promise<number> {
	const refusal = await commitRefusal({ merge: args.includes("--merge") });
	if (!refusal.ok) {
		console.error(`commit gate: ${refusal.error}`);
		return 1;
	}
	if (refusal.value !== undefined) {
		console.error(refusal.value);
		return 1;
	}
	return 0;
}

/** Why the commit is refused, or `undefined` when it goes ahead. */
async function commitRefusal({
	merge,
}: {
	merge: boolean;
}): Promise<Result<string | undefined>> {
	const [staged, paths, markerPath] = await Promise.all([
		stagedTree(),
		stagedPaths(),
		greenMarkerPath(),
	]);
	if (!staged.ok) return staged;
	if (!paths.ok) return paths;
	if (!markerPath.ok) return markerPath;
	const withCode = paths.value.every(isMarkdown)
		? await markdownWithCode({ paths: paths.value })
		: { ok: true as const, value: [] };
	if (!withCode.ok) return withCode;
	const verdict = commitVerdict({
		staged: staged.value,
		green: await readGreenMarker(markerPath.value),
		stagedPaths: paths.value,
		markdownWithCode: withCode.value,
		kind: merge ? "merge" : "commit",
	});
	if (verdict.kind === "refuse") {
		return { ok: true, value: `${verdict.message}\n${EXEMPTION_HINT}` };
	}
	if (verdict.reason !== "markdown-only") return { ok: true, value: undefined };
	return {
		ok: true,
		value: await stagedFormatRefusal({ paths: paths.value }),
	};
}

if (import.meta.main) {
	Deno.exit(await main(Deno.args));
}
