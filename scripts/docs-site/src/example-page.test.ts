/**
 * How an example renders as a literate docs page: its title and
 * introduction, a collapsed Setup, and each test as a heading over prose and
 * code, with a Known bug callout for an ignored test.
 *
 * @module
 */

import { assert, assertEquals } from "@std/assert";
import type { Example, ExampleTest } from "./example.ts";
import {
	exampleLabel,
	exampleSlug,
	exampleTitle,
	ISSUES_URL,
	knownBugCallout,
	renderExample,
} from "./example-page.ts";

/** The repository path of the example every test here renders. */
const FILE = "tests/e2e/deploy-pipeline.test.ts";

/** A template literal's placeholder, as its source text. */
// biome-ignore lint/suspicious/noTemplateCurlyInString: the source text of a placeholder
const SCHEDULE = "${schedule}";

/** Where its source is browsed. */
const SOURCE = "https://example.test/deploy-pipeline.test.ts";

/** The doc comment of the example most tests render. */
const DOC = "A deploy pipeline. It rolls out.";

/**
 * An example of `tests` with the doc comment `doc`, and no setup unless given.
 *
 * @param options.tests - Its tests
 * @param options.doc - Its doc comment's text
 * @param options.setup - Its top-level code
 * @returns The example
 */
function exampleOf({
	tests,
	doc,
	setup = "",
}: {
	tests: readonly ExampleTest[];
	doc: string | undefined;
	setup?: string;
}): Example {
	return { file: FILE, doc, packages: ["job"], setup, tests };
}

/** A test named `name` that runs, with `passages`. */
function testOf({
	name,
	passages,
}: {
	name: string;
	passages: ExampleTest["passages"];
}): ExampleTest {
	return {
		name,
		ignored: false,
		issues: [],
		note: undefined,
		loop: undefined,
		passages,
	};
}

Deno.test("exampleSlug and exampleLabel come from the test file's name", () => {
	// Given: a scenario's test file, FILE

	// When: naming its page
	const slug = exampleSlug(FILE);
	const label = exampleLabel(FILE);

	// Then: the slug drops .test.ts, and the label reads as words
	assertEquals(
		{ slug, label },
		{ slug: "deploy-pipeline", label: "Deploy pipeline" },
		"the slug and label should come from the file name",
	);
});

Deno.test("exampleTitle is the doc comment's first clause, or the label without one", () => {
	// Given: a doc whose first sentence has a colon, one without, and no doc
	const clause = exampleOf({
		tests: [],
		doc: "`@sekhmet/effect` panics never reach `a.b`: a throwing map\nsettles. More.",
	});
	const sentence = exampleOf({ tests: [], doc: DOC });
	const none = exampleOf({ tests: [], doc: undefined });

	// When: titling each
	const titles = [clause, sentence, none].map(exampleTitle);

	// Then: the clause stops at the colon, past the dot in code; the sentence drops its period
	assertEquals(
		titles,
		[
			"`@sekhmet/effect` panics never reach `a.b`",
			"A deploy pipeline",
			"Deploy pipeline",
		],
		"the title should be the first clause, the first sentence, or the file's label",
	);
});

Deno.test("renderExample opens with the title, the rest of the doc, the source link and a collapsed setup", () => {
	/** The example's top-level code. */
	const SETUP = 'import { runJobs } from "@sekhmet/job";';

	// Given: an example whose title is its whole first sentence
	const example = exampleOf({ tests: [], doc: DOC, setup: SETUP });

	// When: rendering it
	const page = renderExample({ example, source: SOURCE });

	// Then: the first sentence is the title only, and the setup is collapsed code
	assertEquals(
		page,
		[
			"# A deploy pipeline",
			"",
			"It rolls out.",
			"",
			`From [\`${FILE}\`](${SOURCE}).`,
			"",
			"::: details Setup",
			"",
			"```ts",
			SETUP,
			"```",
			"",
			":::",
			"",
		].join("\n"),
		"the page should open with the title, intro, source and Setup",
	);
});

Deno.test("renderExample shows each marker as bold prose followed by its code", () => {
	// Given: a test with leading code, a Given and a Then
	const test = testOf({
		name: "deploys",
		passages: [
			{ kind: "code", code: "const N = 1;" },
			{ kind: "prose", marker: "Given", text: "an app" },
			{ kind: "code", code: "const app = start();" },
			{ kind: "prose", marker: "Then", text: "it runs" },
			{ kind: "code", code: "assert(app.running);" },
		],
	});

	// When: rendering it
	const page = renderExample({
		example: exampleOf({ tests: [test], doc: DOC }),
		source: SOURCE,
	});

	// Then: the test is a heading; its leading code is collapsed, and each marker leads its code
	assert(
		page.endsWith(
			[
				"## deploys",
				"",
				"::: details Setup",
				"",
				"```ts",
				"const N = 1;",
				"```",
				"",
				":::",
				"",
				"**Given** an app",
				"",
				"```ts",
				"const app = start();",
				"```",
				"",
				"**Then** it runs",
				"",
				"```ts",
				"assert(app.running);",
				"```",
				"",
			].join("\n"),
		),
		`the test should read as prose over code, got:\n${page}`,
	);
});

Deno.test("renderExample nests steps a heading level down", () => {
	// Given: a test with a step
	const step = testOf({ name: "inner", passages: [] });
	const test = testOf({
		name: "outer",
		passages: [{ kind: "step", test: step }],
	});

	// When: rendering it
	const page = renderExample({
		example: exampleOf({ tests: [test], doc: DOC }),
		source: SOURCE,
	});

	// Then: the step is a level-three heading under the test's level-two one
	assert(
		page.includes("## outer\n\n### inner\n"),
		`the step should nest under its test, got:\n${page}`,
	);
});

Deno.test("renderExample heads an ignored test with a Known bug callout linking its issues", () => {
	/** The issue the test waits on. */
	const ISSUE = 189;

	// Given: an ignored test that mentions the issue
	const test: ExampleTest = {
		...testOf({ name: `pages (ignored until #${ISSUE})`, passages: [] }),
		ignored: true,
		issues: [ISSUE],
	};

	// When: rendering it
	const page = renderExample({
		example: exampleOf({ tests: [test], doc: DOC }),
		source: SOURCE,
	});

	// Then: the callout follows the heading
	assert(
		page.includes(
			`## pages (ignored until #${ISSUE})\n\n${knownBugCallout([ISSUE])}\n`,
		),
		`the callout should follow the heading, got:\n${page}`,
	);

	assertEquals(
		knownBugCallout([ISSUE]),
		`::: warning Known bug\nThis test is ignored until [#${ISSUE}](${ISSUES_URL}${ISSUE}) lands: it shows the behavior the fix should bring, and doesn't run yet.\n:::`,
		"the callout should be a warning linking the issue",
	);
});

Deno.test("renderExample notes a looped test's loop and shows its placeholders as code", () => {
	// Given: a test registered once per case
	const test: ExampleTest = {
		...testOf({ name: `settles (${SCHEDULE})`, passages: [] }),
		loop: "for (const { schedule } of CASES)",
	};

	// When: rendering it
	const page = renderExample({
		example: exampleOf({ tests: [test], doc: DOC }),
		source: SOURCE,
	});

	// Then: the placeholder is code in the heading, and the loop is named under it
	assert(
		page.includes(
			"## settles (`schedule`)\n\nRuns once per case of `for (const { schedule } of CASES)`.\n",
		),
		`the heading and loop note should name the case, got:\n${page}`,
	);
});

Deno.test("renderExample fences code with more backticks than it holds, and escapes tags in headings", () => {
	// Given: code holding a triple-backtick string, under a name with a type argument
	const code = "const md = '```ts';";
	const test = testOf({
		name: "parses Lifetime<T> but not `Vow<T>`",
		passages: [
			{ kind: "prose", marker: "Given", text: "markdown" },
			{ kind: "code", code },
		],
	});

	// When: rendering it
	const page = renderExample({
		example: exampleOf({ tests: [test], doc: DOC }),
		source: SOURCE,
	});

	// Then: the fence is four backticks, and only the tag outside code is escaped
	assert(
		page.includes(`\`\`\`\`ts\n${code}\n\`\`\`\``),
		`the fence should outrun the code's backticks, got:\n${page}`,
	);

	assert(
		page.includes("## parses Lifetime&lt;T> but not `Vow<T>`"),
		`the heading should escape < outside code spans, got:\n${page}`,
	);
});

Deno.test("renderExample shows a test's note under its heading", () => {
	/** What the comment above the test says. */
	const NOTE = "These pin today's behavior until #114 is decided.";

	// Given: a test with a note
	const test: ExampleTest = {
		...testOf({ name: "pins", passages: [] }),
		note: NOTE,
	};

	// When: rendering it
	const page = renderExample({
		example: exampleOf({ tests: [test], doc: DOC }),
		source: SOURCE,
	});

	// Then: the note is a paragraph right under the heading
	assert(
		page.includes(`## pins\n\n${NOTE}\n`),
		`the note should follow the heading, got:\n${page}`,
	);
});
