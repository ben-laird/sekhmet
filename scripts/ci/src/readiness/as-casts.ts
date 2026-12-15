/**
 * The `as-casts` check: package source adds no `as` cast. A cast asserts a
 * type the compiler couldn't prove, so code narrows, parses or fixes the
 * type instead (`.claude/skills/patterns/reference.md`, "The one sanctioned `as`"). Each
 * file may keep the casts its allowance lists, exactly: one more fails,
 * one fewer makes the allowance stale, so the count only goes down.
 *
 * Its allowances live here, not in `allowlisted.ts`, so the list of
 * casts and the reason for each sit beside the check; its test fails an
 * allowance whose file was deleted.
 *
 * @module
 */

import type { Finding } from "./finding.ts";
import { lineAt, type SourceViews } from "./source.ts";

/**
 * How many `as` casts one file may keep, and why. A file with more fails
 * the gate; a file with fewer makes its allowance stale, so the list only
 * tightens.
 */
export interface CastAllowance {
	/** Repo-relative path of the file */
	readonly file: string;
	/** How many casts it keeps */
	readonly count: number;
	/** Why: the sanctioned reason, or the debt's tracking note */
	readonly why: string;
}

/**
 * The sanctioned kind of `as`, the only one new code may add: the static
 * type of a Proxy whose target can't be related to the type it stands for
 * (`.claude/skills/patterns/reference.md`, "The one sanctioned `as`").
 */
export const SANCTIONED_CASTS: readonly CastAllowance[] = [
	{
		file: "packages/atum/src/store/kernel.ts",
		count: 1,
		why: "a store's view and draft are Proxies over an empty shell, which TypeScript can't relate to the store's type",
	},
];

/**
 * The casts package source had when this check landed: debt, listed in
 * `.claude/rules/legacy.md`, removed by narrowing, parsing or fixing the
 * type, never added to.
 */
export const LEGACY_CASTS: readonly CastAllowance[] = [
	{ file: "packages/enum/src/core/mini/exit.ts", count: 1, why: "legacy" },
	{
		file: "packages/enum/src/option/mini/combinators.ts",
		count: 1,
		why: "legacy",
	},
	{ file: "packages/job/src/end/mini/all.ts", count: 1, why: "legacy" },
	{ file: "packages/job/src/erasure.ts", count: 1, why: "legacy" },
	{ file: "packages/matrix/src/mini/core.ts", count: 2, why: "legacy" },
	{
		file: "packages/schema/src/core/mini/annotation.ts",
		count: 1,
		why: "legacy",
	},
	{ file: "packages/schema/src/issue/main/error.ts", count: 1, why: "legacy" },
	{ file: "packages/schema/src/node/mini/core.ts", count: 1, why: "legacy" },
];

/** Import and export specifier lists, whose `as` renames a binding. */
const SPECIFIERS: RegExp =
	/\b(?:import|export)\s+(?:type\s+)?\{[^}]*\}|\b(?:import|export)\s*(?:type\s+)?\*\s*as\s+[A-Za-z_$][\w$]*/g;

/** A mapped type's key clause, whose `as` remaps a key. */
const KEY_REMAP: RegExp = /\[\s*[A-Za-z_$][\w$]*\s+in\s+[^\]]*\]/g;

/** An `as` after an expression, other than `as const`. */
const CAST: RegExp = /(?<=[\w$)\]}>"'`])\s+as\s+(?!const\b)/g;

/** Blanks every character but newlines, keeping indices. */
function blank(text: string): string {
	return text.replace(/[^\n]/g, " ");
}

/**
 * The 1-based line of each `as` cast in a source, read from its structure
 * view (comments and string contents blanked), leaving out `as const`,
 * import and export renames, and mapped-type key remaps.
 *
 * @param options The source text and its views
 * @returns The line of each cast, in order
 */
export function castLines({
	text,
	views,
}: {
	text: string;
	views: SourceViews;
}): number[] {
	const code = views.structure
		.replace(SPECIFIERS, blank)
		.replace(KEY_REMAP, blank);
	return [...code.matchAll(CAST)].map((match) => {
		return lineAt({ text, index: match.index });
	});
}

/** The casts a file may keep: its sanctioned and legacy allowances. */
function allowanceOf(path: string): number {
	return [...SANCTIONED_CASTS, ...LEGACY_CASTS]
		.filter(({ file }) => file === path)
		.reduce((sum, { count }) => sum + count, 0);
}

/**
 * Package source adds no `as` cast: a cast asserts what the compiler
 * couldn't prove. A file with more casts than its allowance reports each
 * one on its line; one with fewer reports its stale allowance, to lower.
 *
 * @param options The file's path, text and views
 * @returns The findings
 */
export function checkAsCasts({
	path,
	text,
	views,
}: {
	path: string;
	text: string;
	views: SourceViews;
}): Finding[] {
	const lines = castLines({ text, views });
	const allowed = allowanceOf(path);
	if (lines.length > allowed) {
		return lines.map((line) => {
			return {
				check: "as-casts",
				file: path,
				line,
				message:
					"an `as` cast asserts a type the compiler couldn't prove; narrow, parse or fix the type instead (the one sanctioned kind, a Proxy's static type, is listed in scripts/ci/src/readiness/as-casts.ts)",
			};
		});
	}
	if (lines.length < allowed) {
		return [
			{
				check: "as-casts",
				file: path,
				message: `the file is allowed ${allowed} \`as\` cast(s) but has ${lines.length}; lower its allowance in scripts/ci/src/readiness/as-casts.ts`,
			},
		];
	}
	return [];
}
