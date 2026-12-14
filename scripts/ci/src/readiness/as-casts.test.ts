import { assertEquals } from "@std/assert";
import {
	castLines,
	checkAsCasts,
	LEGACY_CASTS,
	SANCTIONED_CASTS,
} from "./as-casts.ts";
import { sourceViews } from "./source.ts";

/** A package file with no allowance. */
const PLAIN_FILE = "packages/vow/src/a.ts";

/** The file holding the one sanctioned cast. */
const SANCTIONED_FILE = "packages/atum/src/store/kernel.ts";

/** The lines of each cast in `text`. */
function lines(text: string): number[] {
	return castLines({ text, views: sourceViews(text) });
}

/** The findings for `text` at `path`, as `line message`, up to its first `;`. */
function found({
	path,
	text,
}: {
	readonly path: string;
	readonly text: string;
}): string[] {
	return checkAsCasts({ path, text, views: sourceViews(text) }).map(
		({ line, message }) => `${line ?? "-"} ${message.split(";")[0]}`,
	);
}

Deno.test("castLines finds each cast, and not as const, renames or key remaps", () => {
	// Given: casts, and every `as` that isn't one
	const text = [
		'import { a as b } from "./a.ts";',
		'import * as ns from "./ns.ts";',
		"export { c as d };",
		"const e = f as unknown as number;",
		"const g = [1] as const;",
		"type H = { [K in keyof I as Uppercase<K>]: I[K] };",
		"// a comment saying x as y",
		'const s = "a string saying x as y";',
		"const t = (u) as T;",
		"export {",
		"\tv as w,",
		'} from "./v.ts";',
	].join("\n");

	// When: finding its casts
	const result = lines(text);

	// Then: the two on line 4 and the one on line 9, nothing else
	assertEquals(result, [4, 4, 9], "only real casts should be found");
});

Deno.test("checkAsCasts reports each cast in a file over its allowance", () => {
	// Given: a file with no allowance, holding one cast
	const text = ["const a = 1;", "const b = a as number;"].join("\n");

	// When: checking it

	// Then: the cast is reported on its line
	assertEquals(
		found({ path: PLAIN_FILE, text }),
		["2 an `as` cast asserts a type the compiler couldn't prove"],
		"a cast in a file with no allowance should be reported",
	);
});

Deno.test("checkAsCasts accepts an allowance met exactly, and flags one undershot", () => {
	// Given: the sanctioned file with its one cast, and with none
	const allowed = SANCTIONED_CASTS.find(({ file }) => file === SANCTIONED_FILE);
	const one = "function f<T>(v: object): T {\n\treturn v as T;\n}";
	const none = "function f(v: object): object {\n\treturn v;\n}";

	// When: checking each

	// Then: the met allowance passes; the undershot one is stale
	assertEquals(allowed?.count, 1, "the sanctioned file should allow one cast");

	assertEquals(
		found({ path: SANCTIONED_FILE, text: one }),
		[],
		"a file meeting its allowance should pass",
	);

	assertEquals(
		found({ path: SANCTIONED_FILE, text: none }),
		["- the file is allowed 1 `as` cast(s) but has 0"],
		"a file under its allowance should report it stale",
	);
});

Deno.test("every allowance names a file in this repo", async () => {
	// Given: every allowance, and the repo root
	const root = new URL("../../../../", import.meta.url);
	const allowances = [...SANCTIONED_CASTS, ...LEGACY_CASTS];

	// When: looking for each one's file
	const missing: string[] = [];
	for (const { file } of allowances) {
		const found = await Deno.stat(new URL(file, root)).then(
			() => true,
			() => false,
		);
		if (!found) missing.push(file);
	}

	// Then: none is missing, so none is stale by deletion
	assertEquals(
		missing,
		[],
		"an allowance for a deleted file should be removed",
	);
});
