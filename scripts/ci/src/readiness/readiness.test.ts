import { assertEquals } from "@std/assert";
import { docLintMembers, readWorkspace, staticFindings } from "./readiness.ts";

const ROOT = JSON.stringify({
	workspace: ["./packages/*", "./scripts/*", "./scripts/add/templates/*"],
	publish: { exclude: ["**/*.test.ts", "packages/*/tests/"] },
});
const MIT = "MIT License\n";

function cleanRepo(): Map<string, string> {
	return new Map([
		["deno.json", ROOT],
		[
			"packages/a/deno.json",
			JSON.stringify({
				name: "@sekhmet/a",
				license: "MIT",
				exports: { ".": "./mod.ts" },
			}),
		],
		["packages/a/README.md", '```ts\nimport { a } from "@sekhmet/a";\n```'],
		["packages/a/LICENSE.md", MIT],
		["packages/a/docs/glossary.md", "# Glossary"],
		["packages/b/docs/glossary.md", "# Glossary"],
		[
			"packages/a/mod.ts",
			'/**\n * A.\n *\n * @module\n */\nimport { b } from "@std/assert";\n/** ```ts\n * import { a } from "@sekhmet/a";\n * ``` */\nexport const a = b;',
		],
		[
			"packages/a/mod.test.ts",
			'import { z } from "npm:z";\nDeno.test("a", () => {\n\t// Given: a\n\t// When: b\n\t// Then: c\n});',
		],
		[
			"packages/b/deno.json",
			JSON.stringify({
				name: "@sekhmet/b",
				publish: false,
				exports: "./mod.ts",
			}),
		],
		["packages/b/mod.ts", "export const b = 1;"],
		["scripts/ci/deno.json", JSON.stringify({ name: "@sekhmet/ci" })],
		["scripts/add/templates/lib/deno.json", JSON.stringify({ name: "@x/t" })],
	]);
}

Deno.test("staticFindings passes a ready repo, where tests may import anything", () => {
	// Given: a published package with every file, an unpublished one without
	// README or LICENSE, and a test that imports from npm
	const files = cleanRepo();

	// When: running the static checks
	const findings = staticFindings(files);

	// Then: there is nothing to report
	assertEquals(findings, []);
});

Deno.test("staticFindings checks schema source, not its tests, for module state", () => {
	// Given: the ready repo with a schema package whose source and test both
	// declare a top-level let
	const files = cleanRepo();
	files.set(
		"packages/schema/deno.json",
		JSON.stringify({
			name: "@sekhmet/schema",
			publish: false,
			exports: { ".": "./mod.ts" },
		}),
	);
	files.set("packages/schema/mod.ts", 'export * from "./src/a.ts";');
	files.set("packages/schema/docs/glossary.md", "# Glossary");
	files.set("packages/schema/src/a.ts", "let count = 0;\nexport const a = 1;");
	files.set(
		"packages/schema/src/a.test.ts",
		'let seen = 0;\nDeno.test("a", () => {\n\t// Given: a\n\t// When: b\n\t// Then: c\n});',
	);

	// When: running the static checks
	const findings = staticFindings(files);

	// Then: only the source's let is reported
	assertEquals(
		findings.map(({ check, file, line }) => `${check} ${file}:${line}`),
		["module-state packages/schema/src/a.ts:1"],
	);
});

Deno.test("staticFindings asks package tests, not script tests, for assertion messages", () => {
	// Given: the same bare assertion in a package test and a script test
	const test = `import { assert } from "@std/assert";\nDeno.test("a", () => {\n\t// Given: a\n\t// When: b\n\t// Then: c\n\tassert(true);\n});`;
	const files = cleanRepo();
	files.set("packages/a/src/a.test.ts", test);
	files.set("scripts/ci/a.test.ts", test);

	// When: running the static checks
	const findings = staticFindings(files);

	// Then: only the package test is reported, at the assertion
	assertEquals(
		findings.map(({ check, file, line }) => `${check} ${file}:${line}`),
		["assertion-messages packages/a/src/a.test.ts:6"],
		"only the package test's assertion should be reported",
	);
});

Deno.test("staticFindings asks package tests, not script tests, for their forms", () => {
	// Given: the same renamed sekhmet import in a package test and a script test
	const test = `import { a as renamed } from "@sekhmet/a";\nDeno.test("a", () => {\n\t// Given: a\n\t// When: b\n\t// Then: c\n});`;
	const files = cleanRepo();
	files.set("packages/a/src/a.test.ts", test);
	files.set("scripts/ci/a.test.ts", test);

	// When: running the static checks
	const findings = staticFindings(files);

	// Then: only the package test is reported, at the import
	assertEquals(
		findings.map(({ check, file, line }) => `${check} ${file}:${line}`),
		["test-forms packages/a/src/a.test.ts:1"],
		"only the package test's rename should be reported",
	);
});

Deno.test("staticFindings asks the root tests/ for assertion messages and forms too", () => {
	// Given: a workspace test with a renamed import and a bare assertion
	const files = cleanRepo();
	files.set(
		"tests/a.test.ts",
		`import { a as renamed } from "@sekhmet/a";\nimport { assert } from "@std/assert";\nDeno.test("a", () => {\n\t// Given: a\n\t// When: b\n\t// Then: c\n\tassert(renamed);\n});`,
	);

	// When: running the static checks
	const findings = staticFindings(files);

	// Then: both are reported, as for a package test
	assertEquals(
		findings.map(({ check, file, line }) => `${check} ${file}:${line}`),
		["assertion-messages tests/a.test.ts:7", "test-forms tests/a.test.ts:1"],
		"the root tests/ should be checked like package tests",
	);
});

Deno.test("staticFindings reports each kind of failure with its check", () => {
	// Given: the ready repo broken in one way per check
	const files = cleanRepo();
	files.set("deno.json", JSON.stringify({ ...JSON.parse(ROOT), publish: {} }));
	files.delete("packages/a/README.md");
	files.delete("packages/b/docs/glossary.md");
	files.set(
		"packages/a/mod.ts",
		'import { z } from "npm:z";\n/** import { x } from "@sekhmet/a/x"; */\nexport const a = z;',
	);
	files.set("packages/a/other.test.ts", 'Deno.test("bare", () => {});');

	// When: running the static checks
	const findings = staticFindings(files);

	// Then: each failure is reported once, by its check
	assertEquals(findings.map(({ check }) => check).sort(), [
		"given-when-then",
		"glossary",
		"imports",
		"module-doc",
		"package-files",
		"publish-exclude",
		"specifiers",
	]);
});

Deno.test("staticFindings asks only published packages for module docs and README examples", () => {
	// Given: the published package's README loses its example and its module
	// doc, and the unpublished package has neither
	const files = cleanRepo();
	files.set("packages/a/README.md", "# a\n\nProse only.");
	files.set("packages/a/mod.ts", "/** A. */\nexport const a = 1;");
	files.set("packages/b/README.md", "# b");

	// When: running the static checks
	const findings = staticFindings(files);

	// Then: only the published package is reported, once per check
	assertEquals(
		findings.map(({ check, file }) => `${check} ${file}`),
		["module-doc packages/a/mod.ts", "readme-examples packages/a/README.md"],
	);
});

Deno.test("staticFindings reports a todo import only in package source", () => {
	// Given: the same todo import in package source, a package's top-level
	// module, a package test, a script and the workflow package itself
	const call = 'import { todo as t } from "@sekhmet/workflow/todo";\nt();';
	const files = cleanRepo();
	files.set("packages/a/src/a.ts", call);
	files.set(
		"packages/a/src/a.test.ts",
		`${call}\nDeno.test("a", () => {\n\t// Given: a\n\t// When: b\n\t// Then: c\n});`,
	);
	files.set("packages/b/mod.ts", `${call}\nexport const b = 1;`);
	files.set("scripts/ci/x.ts", call);
	files.set(
		"packages/workflow/deno.json",
		JSON.stringify({
			name: "@sekhmet/workflow",
			publish: false,
			exports: "./mod.ts",
		}),
	);
	files.set("packages/workflow/mod.ts", 'export * from "./src/todo/mod.ts";');

	// When: running the static checks
	const findings = staticFindings(files);

	// Then: only the other packages' source is reported, at the import (the
	// test's rename is test-forms' to report)
	assertEquals(
		findings
			.filter(({ check }) => check === "todo")
			.map(({ check, file, line }) => [check, file, line]),
		// {}
		[
			["todo", "packages/b/mod.ts", 1],
			["todo", "packages/a/src/a.ts", 1],
		],
	);
});

Deno.test("staticFindings reports British spellings in docs and source, but not in release history", () => {
	// Given: the same British word in a guide, in package source and in a
	// changelog
	// The word is split so that this file passes the check it tests
	const prose = ["Its default behavi", "our."].join("");
	const files = cleanRepo();
	files.set("packages/a/docs/guide.md", prose);
	files.set("packages/a/src/a.ts", `/** ${prose} */\nexport const a = 1;`);
	files.set("packages/a/CHANGELOG.md", prose);

	// When: running the static checks
	const findings = staticFindings(files);

	// Then: the guide and the source are reported, the changelog is not
	assertEquals(
		findings
			.filter(({ check }) => check === "american-english")
			.map(({ file, line }) => [file, line]),
		// {}
		[
			["packages/a/docs/guide.md", 1],
			["packages/a/src/a.ts", 1],
		],
		"British spellings should be reported everywhere but release history",
	);
});

Deno.test("docLintMembers covers packages and scripts but not the add templates", () => {
	// Given: the ready repo's workspace
	const workspace = readWorkspace(cleanRepo());

	// When: choosing the members to doc-lint
	const members = workspace.ok ? docLintMembers(workspace.value) : [];

	// Then: the templates are left out
	assertEquals(
		members.map(({ dir }) => dir),
		["packages/a", "packages/b", "scripts/ci"],
	);
});

Deno.test("staticFindings reads nothing under a vendored root", () => {
	// Given: a vendored test with no Given/When/Then comments and a vendored
	// module with a British spelling, beside a script test missing them too
	// The word is split so that this file passes the check it tests
	const prose = ["Its default behavi", "our."].join("");
	const bare = 'Deno.test("bare", () => {});';
	const files = cleanRepo();
	files.set("scripts/claude-layout/claude-layout.test.ts", bare);
	files.set("scripts/claude-layout/claude-layout.ts", `/** ${prose} */`);
	files.set("scripts/ci/bare.test.ts", bare);

	// When: running the static checks
	const findings = staticFindings(files);

	// Then: only the script test outside the vendored root is reported
	assertEquals(
		findings.map(({ check, file }) => [check, file]),
		// {}
		[["given-when-then", "scripts/ci/bare.test.ts"]],
		"a vendored root should be skipped by every check, and nothing else",
	);
});
