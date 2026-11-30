import { assertEquals } from "@std/assert";
import plugin from "./plugin.ts";
import { ROOM_TO_BREATHE_MESSAGE } from "./room-to-breathe.ts";

/** The rule's id, as Deno reports it. */
const RULE_ID = "sekhmet/room-to-breathe";

/** A test module's file name, which the rule reads. */
const TEST_FILE = "feature.test.ts";

/** The import line the sources share. */
const IMPORT_ASSERT =
	'import { assert, assertEquals, assertRejects } from "@std/assert";';

/** What linting a source gives: the rule's diagnostics, and the source fixed. */
interface Linted {
	/** The text each diagnostic covers */
	readonly reported: readonly string[];
	/** How many diagnostics carry a fix */
	readonly fixable: number;
	/** The source with every fix applied */
	readonly fixed: string;
}

/** Lints a source with the plugin, and applies every fix. */
function lint({
	source,
	file = TEST_FILE,
}: {
	source: string;
	file?: string;
}): Linted {
	const diagnostics = Deno.lint
		.runPlugin(plugin, file, source)
		.filter(({ id }) => id === RULE_ID);
	// {}
	const fixes = diagnostics
		.flatMap(({ fix }) => fix ?? [])
		.toSorted((a, b) => b.range[0] - a.range[0]);
	// {}
	let fixed = source;
	for (const { range, text = "" } of fixes) {
		fixed = fixed.slice(0, range[0]) + text + fixed.slice(range[1]);
	}
	return {
		reported: diagnostics.map(({ range }) => source.slice(...range)),
		fixable: diagnostics.filter(({ fix }) => (fix ?? []).length > 0).length,
		fixed,
	};
}

/** Joins lines into a source with a trailing newline. */
function lines(...source: readonly string[]): string {
	return `${source.join("\n")}\n`;
}

Deno.test("room-to-breathe reports an assertion right after a statement, and fixes it with a blank line", () => {
	// Given: an assertion directly under the statement before it
	const source = lines(
		IMPORT_ASSERT,
		"",
		'Deno.test("t", () => {',
		"\tconst value = 1;",
		'\tassertEquals(value, 1, "value should be 1");',
		"});",
	);

	// When: it is linted
	const { reported, fixable, fixed } = lint({ source });

	// Then: the assertion is reported, and the fix puts a blank line above it
	assertEquals(
		reported,
		['assertEquals(value, 1, "value should be 1");'],
		"the cramped assertion should be the one reported",
	);

	assertEquals(fixable, 1, "the report should carry a fix");

	assertEquals(
		fixed,
		lines(
			IMPORT_ASSERT,
			"",
			'Deno.test("t", () => {',
			"\tconst value = 1;",
			"",
			'\tassertEquals(value, 1, "value should be 1");',
			"});",
		),
		"the fix should insert one empty line above the assertion",
	);
});

Deno.test("room-to-breathe counts a leading comment as part of the assertion", () => {
	// Given: a // Then: comment directly above an assertion, after a blank
	// line, and one crammed under the statement before it
	const spaced = lines(
		IMPORT_ASSERT,
		'Deno.test("t", () => {',
		"\tconst value = 1;",
		"",
		"\t// Then: it is one",
		'\tassert(value === 1, "value should be 1");',
		"});",
	);
	const cramped = lines(
		IMPORT_ASSERT,
		'Deno.test("t", () => {',
		"\tconst value = 1;",
		"\t// Then: it is one",
		'\tassert(value === 1, "value should be 1");',
		"});",
	);

	// When: both are linted
	const fromSpaced = lint({ source: spaced });
	const fromCramped = lint({ source: cramped });

	// Then: only the cramped one is reported, and its fix goes above the comment
	assertEquals(
		fromSpaced.reported,
		[],
		"a blank line above the leading comment should be room enough",
	);

	assertEquals(
		fromCramped.fixed,
		spaced,
		"the fix should insert the blank line above the leading comment",
	);
});

Deno.test("room-to-breathe exempts a block's first statement, in t.step callbacks and if blocks too", () => {
	// Given: assertions that open their blocks, and an unbraced if body
	const source = lines(
		IMPORT_ASSERT,
		'Deno.test("t", async (t) => {',
		'\tawait t.step("s", () => {',
		'\t\tassert(true, "true should hold");',
		"\t});",
		"",
		"\tif (Math.random() < 2) {",
		'\t\tassert(true, "true should hold");',
		"\t}",
		'\tif (Math.random() < 2) assert(true, "true should hold");',
		"});",
	);

	// When: it is linted
	const { reported } = lint({ source });

	// Then: nothing is reported
	assertEquals(reported, [], "a block's first statement should be exempt");
});

Deno.test("room-to-breathe matches awaited, renamed and namespaced assertions by their import", () => {
	// Given: an awaited assertRejects, a renamed and a namespaced assertion,
	// and an `assert` imported from elsewhere
	const source = lines(
		'import { assertRejects, assertEquals as same } from "@std/assert";',
		'import * as asserts from "jsr:@std/assert@1";',
		'import { assert } from "./own-assert.ts";',
		'Deno.test("t", async () => {',
		"\tconst value = 1;",
		"\tawait assertRejects(() => Promise.reject(new Error()));",
		"\tsame(value, 1);",
		"\tasserts.assertEquals(value, 1);",
		"\tassert(value === 1);",
		"});",
	);

	// When: it is linted
	const { reported } = lint({ source });

	// Then: the three @std/assert calls are reported, the local assert is not
	assertEquals(
		reported,
		[
			"await assertRejects(() => Promise.reject(new Error()));",
			"same(value, 1);",
			"asserts.assertEquals(value, 1);",
		],
		"only calls bound to @std/assert should be reported",
	);
});

Deno.test("room-to-breathe asks a doc-commented constant for room, and no other declaration", () => {
	// Given: a doc-commented const under another, an exported one, a const
	// with a line comment and a doc-commented let
	const source = lines(
		"/** One. */",
		"const ONE = 1;",
		"/** Two. */",
		"const TWO = 2;",
		"/** Three. */",
		"export const THREE = 3;",
		"// Four.",
		"const FOUR = 4;",
		"/** Five. */",
		"let five = 5;",
	);

	// When: it is linted
	const { reported, fixed } = lint({ source });

	// Then: the second and the exported doc-commented constants are reported
	assertEquals(
		reported,
		["const TWO = 2;", "export const THREE = 3;"],
		"only doc-commented const declarations should need room",
	);

	assertEquals(
		fixed,
		lines(
			"/** One. */",
			"const ONE = 1;",
			"",
			"/** Two. */",
			"const TWO = 2;",
			"",
			"/** Three. */",
			"export const THREE = 3;",
			"// Four.",
			"const FOUR = 4;",
			"/** Five. */",
			"let five = 5;",
		),
		"the fix should open a blank line above each reported doc comment",
	);
});

Deno.test("room-to-breathe reads a trailing comment as the previous statement's", () => {
	// Given: an assertion under a statement with a comment trailing it
	const source = lines(
		IMPORT_ASSERT,
		"const value = 1; // the value",
		"assert(value === 1);",
	);

	// When: it is linted
	const { reported, fixed } = lint({ source });

	// Then: it is reported, and the fix goes below the trailing comment
	assertEquals(
		reported,
		["assert(value === 1);"],
		"the assertion should be reported",
	);

	assertEquals(
		fixed,
		lines(
			IMPORT_ASSERT,
			"const value = 1; // the value",
			"",
			"assert(value === 1);",
		),
		"the blank line should go below the trailing comment",
	);
});

Deno.test("room-to-breathe reads a // {} closer as the end of the chain above it", () => {
	// Given: an assertion right under a wrapped chain's // {} closer, and one
	// a blank line below it
	const cramped = lines(
		IMPORT_ASSERT,
		"const value = [1]",
		"\t.map((n) => n);",
		"// {}",
		"assert(value.length === 1);",
	);
	const spaced = lines(
		IMPORT_ASSERT,
		"const value = [1]",
		"\t.map((n) => n);",
		"// {}",
		"",
		"assert(value.length === 1);",
	);

	// When: both are linted
	const fromCramped = lint({ source: cramped });
	const fromSpaced = lint({ source: spaced });

	// Then: the fix keeps the closer on the chain, and the spaced one passes
	assertEquals(
		fromCramped.fixed,
		spaced,
		"the blank line should go below the // {} closer, not above it",
	);

	assertEquals(
		fromSpaced.reported,
		[],
		"a blank line below the closer should be room enough",
	);
});

Deno.test("room-to-breathe reports an assertion sharing its line with no fix, and skips non-test files", () => {
	// Given: an assertion on the same line as the statement before it
	const source = lines(IMPORT_ASSERT, "const value = 1; assert(value === 1);");

	// When: it is linted as a test file and as a source file
	const asTest = lint({ source });
	const asSource = lint({ source, file: "feature.ts" });

	// Then: the test file reports it without a fix; the source file not at all
	assertEquals(
		asTest.reported,
		["assert(value === 1);"],
		"the assertion should be reported",
	);

	assertEquals(asTest.fixable, 0, "a same-line statement should get no fix");

	assertEquals(asSource.reported, [], "a non-test file should not be linted");
});

Deno.test("room-to-breathe reports with its message", () => {
	// Given: one cramped assertion
	const source = lines(
		IMPORT_ASSERT,
		"const value = 1;",
		"assert(value === 1);",
	);

	// When: it is linted
	const messages = Deno.lint
		.runPlugin(plugin, TEST_FILE, source)
		.map(({ message }) => message);
	// {}

	// Then: the diagnostic carries the rule's message
	assertEquals(
		messages,
		[ROOM_TO_BREATHE_MESSAGE],
		"the diagnostic should carry the rule's message",
	);
});
