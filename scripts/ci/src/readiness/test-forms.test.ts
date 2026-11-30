import { assertEquals } from "@std/assert";
import { sourceViews } from "./source.ts";
import {
	checkTestForms,
	isSplitMainForm,
	resolveImport,
	type TestSuite,
} from "./test-forms.ts";
import type { Member } from "./workspace.ts";

function member({
	name,
	exports,
}: {
	name: string;
	exports: Record<string, string>;
}): Member {
	const dir = `packages/${name}`;
	return {
		dir,
		manifestPath: `${dir}/deno.json`,
		manifestText: "",
		manifest: {
			name: `@sekhmet/${name}`,
			publish: true,
			publishExclude: [],
			exports,
			workspace: [],
		},
	};
}

/** A split package: each feature has a main and a mini export. */
const ENUM = member({
	name: "enum",
	exports: {
		"./option": "./src/option/main/mod.ts",
		"./option/mini": "./src/option/mini/mod.ts",
		"./option/mini/core": "./src/option/mini/core.ts",
		"./result/mini": "./src/result/mini/mod.ts",
	},
});

/** A package whose root is a split feature's main. */
const VOW = member({
	name: "vow",
	exports: { ".": "./mod.ts", "./mini": "./src/mini/mod.ts" },
});

/** A classes-only package, with no main/mini split. */
const DISPATCH = member({ name: "dispatch", exports: { ".": "./mod.ts" } });

/** Every package the fixtures import from. */
const PACKAGES: readonly Member[] = [DISPATCH, ENUM, VOW];

/** A main test in the enum package. */
const MAIN_TEST = "packages/enum/src/option/main/mod.test.ts";

/** A mini test in the enum package. */
const MINI_TEST = "packages/enum/src/option/mini/core.test.ts";

function check({
	path,
	lines,
	suite = { kind: "package", owner: ENUM },
}: {
	path: string;
	lines: string[];
	suite?: TestSuite;
}): string[] {
	const text = lines.join("\n");
	return checkTestForms({
		path,
		text,
		views: sourceViews(text),
		suite,
		packages: PACKAGES,
	}).map(({ line, message }) => `${line}: ${message}`);
}

Deno.test("checkTestForms holds a workspace test to the packages' public main exports", () => {
	// Given: a root tests/ test importing a main export, a named mini export,
	// a mini namespace, a package's source by path, and its own helper
	const lines = [
		'import { Option } from "@sekhmet/enum/option";',
		'import { Some } from "@sekhmet/enum/option/mini";',
		'import * as mini from "@sekhmet/vow/mini";',
		'import { Vow } from "../packages/vow/mod.ts";',
		'import { fixture } from "./fixture.ts";',
	];

	// When: checking its imports
	const findings = check({
		path: "tests/enum-on-vow.test.ts",
		lines,
		suite: { kind: "workspace" },
	});

	// Then: the named mini import and the reach into vow are reported
	assertEquals(
		findings.map((finding) => finding.slice(0, finding.indexOf(";"))),
		[
			'2: a main test imports the mini form "@sekhmet/enum/option/mini"',
			'4: a workspace test imports "../packages/vow/mod.ts" from inside @sekhmet/vow',
		],
		"only the named mini import and the path into a package should be reported",
	);
});

Deno.test("checkTestForms reports a main test's named imports of mini forms", () => {
	// Given: a main test importing mini forms by export, alias and relative
	// path, and main forms, a classes-only package and the standard library
	const lines = [
		'import { Some } from "@sekhmet/enum/option/mini";',
		'import { isSome } from "../mini/mod.ts";',
		'import { None } from "@/src/option/mini/core.ts";',
		'import { Option } from "./mod.ts";',
		'import { DispatchController } from "@sekhmet/dispatch";',
		'import { assert } from "@std/assert";',
	];

	// When: checking its imports
	const findings = check({ path: MAIN_TEST, lines });

	// Then: each mini import is reported on its line
	assertEquals(
		findings.map((finding) => finding.slice(0, finding.indexOf(";"))),
		[
			'1: a main test imports the mini form "@sekhmet/enum/option/mini"',
			'2: a main test imports the mini form "../mini/mod.ts"',
			'3: a main test imports the mini form "@/src/option/mini/core.ts"',
		],
		"only the mini imports should be reported",
	);
});

Deno.test("checkTestForms lets a main test reach mini forms through a namespace import", () => {
	// Given: a main test of fromMini that imports the mini module as a
	// namespace, under any name
	const lines = [
		'import * as mini from "../mini/mod.ts";',
		'import * as optionMini from "@sekhmet/enum/option/mini";',
	];

	// When: checking its imports
	const findings = check({ path: MAIN_TEST, lines });

	// Then: there is nothing to report
	assertEquals(findings, [], "a namespace import of mini should be allowed");
});

Deno.test("checkTestForms reports a mini test's imports of split features' main forms", () => {
	// Given: a mini test importing a split root, a main module, a
	// classes-only package and mini forms
	const lines = [
		'import { Vow } from "@sekhmet/vow";',
		'import { Option } from "@/src/option/main/mod.ts";',
		'import { DispatchController } from "@sekhmet/dispatch";',
		'import { poll } from "@sekhmet/vow/mini";',
		'import { Some } from "./core.ts";',
	];

	// When: checking its imports
	const findings = check({ path: MINI_TEST, lines });

	// Then: only the two main forms are reported
	assertEquals(
		findings.map((finding) => finding.slice(0, finding.indexOf(";"))),
		[
			'1: a mini test imports the main form "@sekhmet/vow"',
			'2: a mini test imports the main form "@/src/option/main/mod.ts"',
		],
		"only the split features' main forms should be reported",
	);
});

Deno.test("checkTestForms lets a mini test reach main forms through a namespace import", () => {
	// Given: a mini test of the boundary that imports main modules as
	// namespaces, under any name
	const lines = [
		'import * as main from "../main/mod.ts";',
		'import * as vow from "@sekhmet/vow";',
	];

	// When: checking its imports
	const findings = check({ path: MINI_TEST, lines });

	// Then: there is nothing to report
	assertEquals(findings, [], "a namespace import of main should be allowed");
});

Deno.test("checkTestForms reports a renamed sekhmet import, not a renamed std one", () => {
	// Given: a rename from a sekhmet package and one from the standard library
	const lines = [
		'import { Ok as MiniOk, Err } from "@sekhmet/enum/result/mini";',
		'import { unreachable as fail } from "@std/assert";',
	];

	// When: checking its imports
	const findings = check({ path: MINI_TEST, lines });

	// Then: only the sekhmet rename is reported
	assertEquals(
		findings,
		[
			'1: imports Ok as MiniOk from "@sekhmet/enum/result/mini"; import it under its own name, and reach a clashing form through a namespace import',
		],
		"only the sekhmet rename should be reported",
	);
});

Deno.test("isSplitMainForm knows a split root from a package-local path", () => {
	// Given: vow's root imported through the package alias, and dispatch's
	const vowRoot = resolveImport({
		specifier: "@/mod.ts",
		from: "packages/vow/src/mini/core.test.ts",
		suite: { kind: "package", owner: VOW },
		packages: PACKAGES,
	});
	const dispatchRoot = resolveImport({
		specifier: "@sekhmet/dispatch",
		from: MINI_TEST,
		suite: { kind: "package", owner: ENUM },
		packages: PACKAGES,
	});

	// When: asking whether each is a split feature's main
	const forms = [vowRoot, dispatchRoot].map((target) => {
		return target !== undefined && isSplitMainForm(target);
	});

	// Then: vow's root is, as it has a ./mini sibling; dispatch's is not
	assertEquals(forms, [true, false], "only vow's root should be a split main");
});
