/**
 * The doc-lint readiness check: one `deno doc --lint` run over every
 * member's export set, and its output turned into findings placed in the
 * package they belong to.
 */
import { assertEquals } from "@std/assert";
import { docLintArgs, parseDocLint } from "./doc-lint.ts";
import type { Member } from "./workspace.ts";

/** The repo root the runs below pretend to lint from. */
const REPO_ROOT = "/repo";

/**
 * A workspace member with the given exports, its manifest's `exports` key on
 * line 3.
 */
function member({
	dir,
	name,
	exports,
}: {
	dir: string;
	name: string;
	exports: Record<string, string>;
}): Member {
	return {
		dir,
		manifestPath: `${dir}/deno.json`,
		manifestText: `{\n\t"name": "${name}",\n\t"exports": {}\n}`,
		manifest: {
			name,
			publish: true,
			publishExclude: [],
			exports,
			workspace: [],
		},
	};
}

/** A package with a root and a mini entrypoint. */
const VOW = member({
	dir: "packages/vow",
	name: "@sekhmet/vow",
	exports: { ".": "./mod.ts", "./mini": "./src/mini/mod.ts" },
});

/** A second package, so a run spans the workspace. */
const ENUM = member({
	dir: "packages/enum",
	name: "@sekhmet/enum",
	exports: { "./option": "./src/option/mod.ts", "./core": "./mod.ts" },
});

Deno.test("docLintArgs lints every member's export set in one run", () => {
	// Given: two packages, one with two exports

	// When: building the doc lint arguments
	const args = docLintArgs([VOW, ENUM]);

	// Then: each export target is an entrypoint, relative to the repo root
	assertEquals(
		args,
		[
			"doc",
			"--lint",
			"packages/vow/mod.ts",
			"packages/vow/src/mini/mod.ts",
			"packages/enum/src/option/mod.ts",
			"packages/enum/mod.ts",
		],
		"the arguments should list every package's entrypoints once",
	);
});

Deno.test("docLintArgs lists an entrypoint two exports share once", () => {
	// Given: a package whose two exports point at one file
	const aliased = member({
		dir: "packages/vow",
		name: "@sekhmet/vow",
		exports: { ".": "./mod.ts", "./mod": "./mod.ts" },
	});

	// When: building the doc lint arguments
	const args = docLintArgs([aliased]);

	// Then: the file is an entrypoint once
	assertEquals(
		args,
		["doc", "--lint", "packages/vow/mod.ts"],
		"a shared export target should be linted once",
	);
});

Deno.test("parseDocLint turns diagnostics into findings at repo-relative lines", () => {
	// Given: NO_COLOR output with diagnostics in two packages and the summary
	const output = `error[private-type-ref]: public type 'Vow' references private type 'Params'
  --> /repo/packages/vow/src/mini/core.ts:56:1
   |
56 | export class Vow<T> extends Struct<Params<T>> {

error[missing-jsdoc]: exported symbol is missing JSDoc documentation
  --> /repo/packages/enum/src/option/mini/core.ts:12:1

error: Found 2 documentation lint errors.
`;

	// When: parsing it
	const findings = parseDocLint({
		members: [VOW, ENUM],
		output,
		success: false,
		repoRoot: REPO_ROOT,
	});

	// Then: one finding per diagnostic, at its source line in its package
	assertEquals(
		findings,
		[
			{
				check: "doc-lint",
				file: "packages/vow/src/mini/core.ts",
				line: 56,
				message:
					"private-type-ref: public type 'Vow' references private type 'Params'",
			},
			{
				check: "doc-lint",
				file: "packages/enum/src/option/mini/core.ts",
				line: 12,
				message:
					"missing-jsdoc: exported symbol is missing JSDoc documentation",
			},
		],
		"each diagnostic should become one finding at its file and line",
	);
});

Deno.test("parseDocLint puts a failed run on the manifest of the package it names", () => {
	// Given: a missing-module error naming a file in the vow package
	const missing = `error: Module not found "file://${REPO_ROOT}/packages/vow/mod.ts".`;

	// When: parsing it
	const findings = parseDocLint({
		members: [VOW, ENUM],
		output: missing,
		success: false,
		repoRoot: REPO_ROOT,
	});

	// Then: the finding is on the exports line of vow's deno.json
	assertEquals(
		findings,
		[
			{
				check: "doc-lint",
				file: "packages/vow/deno.json",
				line: 3,
				message: `deno doc --lint failed for @sekhmet/vow: Module not found "file://${REPO_ROOT}/packages/vow/mod.ts".`,
			},
		],
		"the failure should be reported on the manifest of the package it names",
	);
});

Deno.test("parseDocLint puts a failure that names no package on the root manifest", () => {
	// Given: an error naming no workspace file, and a failure with no output
	// it recognizes
	const unplaced = "error: Unable to load the import map.";

	// When: parsing each
	const fromError = parseDocLint({
		members: [VOW, ENUM],
		output: unplaced,
		success: false,
		repoRoot: REPO_ROOT,
	});
	const fromSilence = parseDocLint({
		members: [VOW, ENUM],
		output: "panic",
		success: false,
		repoRoot: REPO_ROOT,
	});

	// Then: both become findings on the root deno.json
	assertEquals(
		[...fromError, ...fromSilence],
		[
			{
				check: "doc-lint",
				file: "deno.json",
				message: "deno doc --lint failed: Unable to load the import map.",
			},
			{
				check: "doc-lint",
				file: "deno.json",
				message: "deno doc --lint failed without a diagnostic: panic",
			},
		],
		"a failure placed in no package should be reported on the root manifest",
	);
});

Deno.test("parseDocLint reports nothing for a clean run", () => {
	// Given: a successful run that printed only a warning
	const output = "Warning Failed resolving types.\nChecked 329 files\n";

	// When: parsing it
	const findings = parseDocLint({
		members: [VOW, ENUM],
		output,
		success: true,
		repoRoot: REPO_ROOT,
	});

	// Then: there are no findings
	assertEquals(findings, [], "a clean run should produce no findings");
});

Deno.test("parseDocLint skips a private type named only in a sealed slot", () => {
	// Given: NO_COLOR output flagging a kernel in an interface's and a class's
	// sealed slot, the same kernel in a plain member, and a string-keyed
	// "sealed" member
	const output = `error[private-type-ref]: public type 'View["sealed"]' references private type 'Kernel'
  --> /repo/packages/vow/src/mini/core.ts:14:2
   |
14 |   readonly [sealed]: Sealed<Kernel>;
   |   ^
   = hint: make the referenced type public or remove the reference

error[private-type-ref]: public type 'Klass.prototype.sealed' references private type 'Kernel'
  --> /repo/packages/vow/src/mini/core.ts:20:2
   |
20 |   declare readonly [sealed]: Sealed<Held<Kernel>>;
   |   ^

error[private-type-ref]: public type 'Leak["kernel"]' references private type 'Kernel'
  --> /repo/packages/vow/src/mini/core.ts:26:2
   |
26 |   readonly kernel: Kernel;
   |   ^

error[private-type-ref]: public type 'Named["sealed"]' references private type 'Kernel'
  --> /repo/packages/vow/src/mini/core.ts:31:2
   |
31 |   readonly sealed: Kernel;
   |   ^

error: Found 4 documentation lint errors.
`;

	// When: parsing it
	const findings = parseDocLint({
		members: [VOW],
		output,
		success: false,
		repoRoot: REPO_ROOT,
	});

	// Then: only the two sealed slots are skipped
	assertEquals(
		findings.map(({ line, message }) => ({ line, message })),
		[
			{
				line: 26,
				message:
					"private-type-ref: public type 'Leak[\"kernel\"]' references private type 'Kernel'",
			},
			{
				line: 31,
				message:
					"private-type-ref: public type 'Named[\"sealed\"]' references private type 'Kernel'",
			},
		],
		"a private type in a sealed slot should be skipped, and every other one flagged",
	);
});
