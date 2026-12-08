/**
 * How a test file reads as a literate example: its doc comment, the
 * packages it imports, its setup, and each test's Given/When/Then passages.
 *
 * @module
 */

import { assert, assertEquals } from "@std/assert";
import {
	dedent,
	describeExampleError,
	type Example,
	type ExampleTest,
	parseExample,
} from "./example.ts";

/** The repository path every source here is read under. */
const FILE = "tests/integration/demo.test.ts";

/** A template literal's placeholder, as its source text. */
// biome-ignore lint/suspicious/noTemplateCurlyInString: the source text of a placeholder
const SCHEDULE = "${schedule}";

/** Joins `lines` into a source file's text. */
function source(lines: readonly string[]): string {
	return `${lines.join("\n")}\n`;
}

/**
 * Reads `lines` as an example, failing the test if it can't be read.
 *
 * @param lines - The source file's lines
 * @returns The example
 */
function read(lines: readonly string[]): Example {
	const parsed = parseExample({ file: FILE, text: source(lines) });
	if (!parsed.ok) throw new Error(describeExampleError(parsed.error));
	return parsed.value;
}

/** The example's only test, failing the test if it has another count. */
function onlyTest(example: Example): ExampleTest {
	const [test, ...rest] = example.tests;
	if (test === undefined || rest.length > 0) {
		throw new Error(`expected one test, found ${example.tests.length}`);
	}
	return test;
}

Deno.test("parseExample reads the leading doc comment without its margins or block tags", () => {
	// Given: a test file whose doc comment links a symbol and ends in @module
	const lines = [
		"/**",
		" * A job run tied to a lifetime. Its ending cancels",
		" * the {@linkcode runJobs} in flight.",
		" *",
		" * @module",
		" */",
		"",
		'import { runJobs } from "@sekhmet/job";',
		'Deno.test("t", () => {});',
	];

	// When: reading it as an example
	const example = read(lines);

	// Then: the doc is its prose, the link as code, with no tags
	assertEquals(
		example.doc,
		"A job run tied to a lifetime. Its ending cancels\nthe `runJobs` in flight.",
		"the doc should drop the margins and @module, and show the link as code",
	);
});

Deno.test("parseExample collects the @sekhmet packages the file imports, once each, sorted", () => {
	// Given: imports of two packages, one twice through a subpath and as a type, and a support module
	const lines = [
		'import { Lifetime } from "@sekhmet/lifetime";',
		'import { Ok } from "@sekhmet/enum/result";',
		'import type { Option } from "@sekhmet/enum/option";',
		'import { assert } from "@std/assert";',
		'import { fakeClock } from "../support/mod.ts";',
		'Deno.test("t", () => {});',
	];

	// When: reading it as an example
	const example = read(lines);

	// Then: each package is named once, by its directory
	assertEquals(
		example.packages,
		["enum", "lifetime"],
		"the packages should be the @sekhmet directories imported, deduplicated and sorted",
	);
});

Deno.test("parseExample puts the top-level code other than tests in the setup, without the doc comment", () => {
	// Given: a doc comment, an import, a helper between two tests, and a type after them
	const lines = [
		"/** Two tests. */",
		'import { assert } from "@std/assert";',
		"",
		'Deno.test("first", () => {});',
		"",
		"/** A helper. */",
		"function helper(): number {",
		"\treturn 1;",
		"}",
		"",
		'Deno.test("second", () => {});',
		"",
		"type Late = string;",
	];

	// When: reading it as an example
	const example = read(lines);

	// Then: the setup holds each run of non-test code, in order, and two tests remain
	assertEquals(
		example.setup,
		[
			'import { assert } from "@std/assert";',
			"",
			"/** A helper. */",
			"function helper(): number {",
			"\treturn 1;",
			"}",
			"",
			"type Late = string;",
		].join("\n"),
		"the setup should be the exact top-level code outside the tests",
	);

	assertEquals(
		example.tests.map((test) => test.name),
		["first", "second"],
		"both tests should be read, in source order",
	);
});

Deno.test("parseExample turns each Given/When/Then comment into prose over the exact code after it", () => {
	// Given: a test whose When runs on over a lowercase line, followed by a why comment
	const lines = [
		'Deno.test("adds", () => {',
		"\t// Given: two numbers",
		"\tconst a = 1;",
		"\tconst b    = `two`;",
		"",
		"\t// When: they are added, once",
		"\t// both are known",
		"\t// A why comment stays in the code.",
		"\tconst sum = a + b;",
		"",
		"\t// Then: the sum is their concatenation",
		'\tassertEquals(sum, "1two", "the sum should concatenate");',
		"});",
	];

	// When: reading its test
	const test = onlyTest(read(lines));

	// Then: prose and code alternate, the code untouched but for its indent
	assertEquals(
		test.passages,
		[
			{ kind: "prose", marker: "Given", text: "two numbers" },
			{ kind: "code", code: "const a = 1;\nconst b    = `two`;" },
			{
				kind: "prose",
				marker: "When",
				text: "they are added, once both are known",
			},
			{
				kind: "code",
				code: "// A why comment stays in the code.\nconst sum = a + b;",
			},
			{ kind: "prose", marker: "Then", text: "the sum is their concatenation" },
			{
				kind: "code",
				code: 'assertEquals(sum, "1two", "the sum should concatenate");',
			},
		],
		"each marker should become prose, followed by the exact code up to the next one",
	);
});

Deno.test("parseExample keeps the code before a test's first marker as its leading code", () => {
	// Given: a test that names a constant before its Given
	const lines = [
		'Deno.test("t", () => {',
		"\t/** The answer. */",
		"\tconst ANSWER = 42;",
		"",
		"\t// Given: the answer",
		"\tconst answer = ANSWER;",
		"});",
	];

	// When: reading its test
	const test = onlyTest(read(lines));

	// Then: the constant leads, as code
	assertEquals(
		test.passages[0],
		{ kind: "code", code: "/** The answer. */\nconst ANSWER = 42;" },
		"the code before the first marker should be the first passage",
	);
});

Deno.test("parseExample reads an ignored test's options and the issues it mentions", () => {
	/** The issue the ignored test waits on. */
	const ISSUE = 189;

	/** Another issue the comment above it mentions. */
	const OTHER_ISSUE = 212;

	// Given: a test registered with options, ignore: true, under a comment naming another issue
	const lines = [
		`// Also blocked by #${OTHER_ISSUE}.`,
		"Deno.test({",
		`\tname: "pages on-call (ignored until #${ISSUE})",`,
		"\tignore: true,",
		"\tfn: async () => {",
		"\t\t// Given: nothing",
		"\t},",
		"});",
	];

	// When: reading its test
	const test = onlyTest(read(lines));

	// Then: it is ignored, named, and links both issues, its name's first
	assertEquals(
		{ name: test.name, ignored: test.ignored, issues: test.issues },
		{
			name: `pages on-call (ignored until #${ISSUE})`,
			ignored: true,
			issues: [ISSUE, OTHER_ISSUE],
		},
		"the options form should give the name, the ignore flag and the issues",
	);

	// Then: the comment above it is its note
	assertEquals(
		test.note,
		`Also blocked by #${OTHER_ISSUE}.`,
		"the comment directly above a test should be its note",
	);
});

Deno.test("parseExample does not count a computed ignore as a known bug", () => {
	// Given: a test ignored only on some runtimes
	const lines = [
		"Deno.test({",
		'\tname: "spawns",',
		'\tignore: typeof Deno.Command !== "function",',
		"\tfn: () => {},",
		"});",
	];

	// When: reading its test
	const test = onlyTest(read(lines));

	// Then: it isn't marked ignored
	assert(!test.ignored, "only ignore: true should mark a test as a known bug");
});

Deno.test("parseExample nests each t.step under its test, read the same way", () => {
	// Given: a test with an awaited step between two markers
	const lines = [
		'Deno.test("outer", async (t) => {',
		"\t// Given: a log",
		"\tconst log: string[] = [];",
		"",
		'\tawait t.step("inner", () => {',
		"\t\t// When: it is written",
		'\t\tlog.push("x");',
		"\t});",
		"",
		"\t// Then: it holds the entry",
		'\tassertEquals(log, ["x"], "the log should hold x");',
		"});",
	];

	// When: reading its test
	const test = onlyTest(read(lines));

	// Then: the step sits between the Given's code and the Then, with its own passages
	assertEquals(
		test.passages.map((passage) => passage.kind),
		["prose", "code", "step", "prose", "code"],
		"the step should be a passage of its own, in place",
	);

	assertEquals(
		test.passages[2],
		{
			kind: "step",
			test: {
				name: "inner",
				ignored: false,
				issues: [],
				note: undefined,
				loop: undefined,
				passages: [
					{ kind: "prose", marker: "When", text: "it is written" },
					{ kind: "code", code: 'log.push("x");' },
				],
			},
		},
		"the step should be read like a test",
	);
});

Deno.test("parseExample reads a loop of tests with its header, template names and per-case code", () => {
	// Given: a loop that names a case's value, then registers a test named by a template
	const lines = [
		"for (const { schedule } of CASES) {",
		"\t/** Whether it yields. */",
		'\tconst yields = schedule !== "sync";',
		"",
		`\tDeno.test(\`settles (${SCHEDULE})\`, () => {`,
		"\t\t// Given: a case",
		"\t\tconst x = yields;",
		"\t});",
		"}",
	];

	// When: reading its test
	const test = onlyTest(read(lines));

	// Then: the name keeps its placeholder, the loop header is kept, and the per-case code leads
	assertEquals(
		{ name: test.name, loop: test.loop, first: test.passages[0] },
		{
			name: `settles (${SCHEDULE})`,
			loop: "for (const { schedule } of CASES)",
			first: {
				kind: "code",
				code: '/** Whether it yields. */\nconst yields = schedule !== "sync";',
			},
		},
		"a looped test should carry its loop and the code each case runs first",
	);
});

Deno.test("parseExample rejects a test registered where an example can't show it", () => {
	/** The line of the helper that registers a test. */
	const LINE = 2;

	// Given: a helper function that registers a test when called
	const text = source([
		"/** A helper. */",
		"function register(): void {",
		'\tDeno.test("hidden", () => {});',
		"}",
	]);

	// When: reading it as an example
	const parsed = parseExample({ file: FILE, text });

	// Then: it is an error naming the helper's line
	assertEquals(
		parsed,
		{ ok: false, error: { kind: "unplaced-test", line: LINE } },
		"a test inside a helper should be an error, not silently dropped",
	);
});

Deno.test("parseExample reads a helper kept in a test file as an example with no tests", () => {
	// Given: a file of helpers only
	const lines = ["export function helper(): void {}"];

	// When: reading it as an example
	const example = read(lines);

	// Then: it has no tests, so it gets no page
	assertEquals(example.tests, [], "a file with no tests should read with none");
});

Deno.test("dedent removes the common indent and the surrounding blank lines", () => {
	// Given: tab-indented code with a deeper line and blank lines around it
	const code = "\n\n\t\tfoo(\n\t\t\tbar,\n\t\t);\n\n";

	// When: dedenting it
	const dedented = dedent(code);

	// Then: the shallowest line starts at the margin, and the nesting stays
	assertEquals(
		dedented,
		"foo(\n\tbar,\n);",
		"dedent should keep relative indentation and drop blank edges",
	);
});

Deno.test("parseExample keeps a closing // {} in the setup, not in the next test's note", () => {
	// Given: a wrapped chain closed by // {} right above a test
	const lines = [
		"const xs = [1, 2]",
		"\t.map((x) => x);",
		"// {}",
		'Deno.test("t", () => {});',
	];

	// When: reading it as an example
	const example = read(lines);

	// Then: the closer ends the setup, and the test has no note
	assertEquals(
		{ setup: example.setup, note: onlyTest(example).note },
		{ setup: "const xs = [1, 2]\n\t.map((x) => x);\n// {}", note: undefined },
		"a // {} closes the code above it",
	);
});
