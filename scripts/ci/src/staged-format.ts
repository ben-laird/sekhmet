/**
 * The format check of a commit the commit gate exempts: no gate run checked
 * its markdown, so the hook runs Biome over the staged copies. This half
 * judges a finished Biome run and is pure; `staged-biome.ts` runs it.
 *
 * @module
 */

/** A finished Biome run: its exit code and everything it printed. */
export interface BiomeRun {
	/** The exit code */
	code: number;
	/** Its stdout, then its stderr */
	output: string;
}

/**
 * What a Biome run says about the files it was given:
 * - `formatted`: it checked them and found nothing wrong
 * - `unformatted`: it checked them and found errors
 * - `not-checked`: it never got as far as checking (a broken configuration,
 *   a launcher without permission, no network to fetch it), whatever its
 *   exit code
 */
export type FormatVerdict = "formatted" | "unformatted" | "not-checked";

/** Biome's closing line, printed only once it has checked the files. */
const CHECKED_LINE = /^Checked \d+ files? in /m;

/**
 * Judges a Biome run. Biome exits 1 both for a badly formatted file and for a
 * configuration it refuses, and its launcher exits 0 without a word when it
 * may not spawn the binary, so only the closing line proves that it checked.
 *
 * @param run - The finished run
 * @returns The verdict
 */
export function formatVerdict(run: BiomeRun): FormatVerdict {
	if (!CHECKED_LINE.test(run.output)) return "not-checked";
	return run.code === 0 ? "formatted" : "unformatted";
}

/**
 * Why a commit is refused over its staged markdown's format, if it is. Files
 * that were never checked refuse it too: a check that cannot run never passes.
 *
 * @param options.run - The finished Biome run
 * @param options.paths - The staged markdown files it was given
 * @returns The message the hook prints, or `undefined` when they are formatted
 */
export function formatRefusal({
	run,
	paths,
}: {
	run: BiomeRun;
	paths: readonly string[];
}): string | undefined {
	const printed = run.output.trim();
	switch (formatVerdict(run)) {
		case "formatted":
			return undefined;
		case "unformatted": {
			const files = paths.map(shellQuote).join(" ");
			return `${printed}\n\nstaged markdown fails CI's Biome check; run \`deno task fmt ${files}\`, stage the result, then commit`;
		}
		case "not-checked": {
			const said = printed === "" ? "it printed nothing" : `\n${printed}`;
			return notChecked(`Biome exited ${run.code} before checking: ${said}`);
		}
	}
}

/**
 * The refusal of a commit whose staged markdown could not be checked.
 *
 * @param cause - What stopped the check
 * @returns The message the hook prints
 */
export function notChecked(cause: string): string {
	return `cannot check the staged markdown's format, so the commit is refused\n${cause}`;
}

const SHELL_SAFE = /^[\w./@%+=:,-]+$/;

/** A path as one word of a POSIX shell command, never read as a flag. */
function shellQuote(path: string): string {
	const operand = path.startsWith("-") ? `./${path}` : path;
	if (SHELL_SAFE.test(operand)) return operand;
	return `'${operand.replaceAll("'", "'\\''")}'`;
}
