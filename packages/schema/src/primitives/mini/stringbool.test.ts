/**
 * How `stringbool` reads a word as a boolean: its frozen default word lists,
 * matched trimmed and ignoring case, the issues for other strings and for
 * non-strings, word lists of its own, and the panic on a word in both lists.
 */

import { Err, Ok } from "@sekhmet/enum/result/mini";
import { definePanicRuntime, Panic } from "@sekhmet/panic/mini";
import { assert, assertEquals, assertThrows } from "@std/assert";
import { parseSync } from "@/src/core/mini/schema.ts";
import { InvalidType, InvalidValue } from "@/src/issue/mini/core.ts";
import { ParseError } from "@/src/parse-sync-error/mini/core.ts";
import {
	STRINGBOOL_FALSY,
	STRINGBOOL_TRUTHY,
	stringbool,
} from "./stringbool.ts";

const panics = definePanicRuntime();

Deno.test("stringbool's default words are the design's lists", () => {
	/** The truthy words the design documents, in order. */
	const DOCUMENTED_TRUTHY = ["true", "1", "yes", "on", "y", "enabled"];

	/** The falsy words the design documents, in order. */
	const DOCUMENTED_FALSY = ["false", "0", "no", "off", "n", "disabled"];

	// Given: the default word lists

	// When: reading them

	// Then: they are exactly the documented words
	assertEquals(
		STRINGBOOL_TRUTHY,
		DOCUMENTED_TRUTHY,
		"the default truthy words should be the documented ones, in order",
	);

	assertEquals(
		STRINGBOOL_FALSY,
		DOCUMENTED_FALSY,
		"the default falsy words should be the documented ones, in order",
	);
});

Deno.test("stringbool's default words are frozen", () => {
	// Given: the default word lists, shared by every stringbool and boolean

	// When: checking whether they can change

	// Then: both are frozen, so no caller can alter another's defaults
	assert(
		Object.isFrozen(STRINGBOOL_TRUTHY),
		"the default truthy words should be frozen",
	);

	assert(
		Object.isFrozen(STRINGBOOL_FALSY),
		"the default falsy words should be frozen",
	);
});

Deno.test("stringbool reads every default word, trimmed and ignoring case", () => {
	const cases: [words: readonly string[], value: boolean][] = [
		[STRINGBOOL_TRUTHY, true],
		[STRINGBOOL_FALSY, false],
	];
	for (const [words, value] of cases) {
		for (const word of words) {
			for (const input of [word, word.toUpperCase(), `  ${word}\t`]) {
				// Given: a default stringbool schema
				const schema = stringbool();

				// When: parsing a default word, in any case, with whitespace
				const result = parseSync(schema, { input, panics });

				// Then: it reads as the word's boolean
				assertEquals(
					result,
					Ok(value),
					`${JSON.stringify(input)} should read as ${value}`,
				);
			}
		}
	}
});

Deno.test("stringbool rejects other strings with InvalidValue", () => {
	/** Every default word, truthy then falsy, as the issue lists them. */
	const DEFAULT_WORDS = [...STRINGBOOL_TRUTHY, ...STRINGBOOL_FALSY];

	for (const input of ["maybe", "", "2", "truthy", "o n"]) {
		// Given: a default stringbool schema
		const schema = stringbool();

		// When: parsing a string in neither list
		const result = parseSync(schema, { input, panics });

		// Then: it fails listing the accepted words
		assertEquals(
			result,
			Err(ParseError(InvalidValue({ input, expected: DEFAULT_WORDS }))),
			`${JSON.stringify(input)} should fail with an InvalidValue issue listing the default words`,
		);
	}
});

Deno.test("stringbool rejects non-strings with InvalidType", () => {
	for (const input of [true, 1, null, undefined]) {
		// Given: a default stringbool schema
		const schema = stringbool();

		// When: parsing a value that is not a string
		const result = parseSync(schema, { input, panics });

		// Then: it fails expecting a string
		assertEquals(
			result,
			Err(ParseError(InvalidType({ input, expected: "string" }))),
			`${String(input)} should fail with an InvalidType issue expecting a string`,
		);
	}
});

Deno.test("stringbool uses configured word lists in place of the defaults", () => {
	/** The configured truthy word, as configured. */
	const TRUTHY = "Oui";

	/** The configured falsy word, as configured. */
	const FALSY = "non";

	/** A default truthy word, configured in neither list. */
	const DEFAULT_WORD = "yes";

	// Given: a stringbool schema with its own words
	const schema = stringbool({ truthy: [TRUTHY], falsy: [FALSY] });

	// When: parsing the configured words and a default one

	// Then: the configured words read, matched ignoring case, and defaults fail
	assertEquals(
		parseSync(schema, { input: "oui", panics }),
		Ok(true),
		"the configured truthy word should read as true, in any case",
	);

	assertEquals(
		parseSync(schema, { input: " NON ", panics }),
		Ok(false),
		"the configured falsy word should read as false, trimmed and in any case",
	);

	assertEquals(
		parseSync(schema, { input: DEFAULT_WORD, panics }),
		Err(
			ParseError(
				InvalidValue({ input: DEFAULT_WORD, expected: [TRUTHY, FALSY] }),
			),
		),
		"a default word should fail, listing only the configured words",
	);
});

Deno.test("stringbool panics on a word in both lists", () => {
	/** The word both lists share, up to case, as the error names it. */
	const SHARED_WORD = "sure";

	// Given: word lists sharing a word, up to case

	// When: building the schema

	// Then: it panics, naming the word
	const thrown = assertThrows(
		() => stringbool({ truthy: ["yes", "Sure"], falsy: ["no", SHARED_WORD] }),
		Panic,
		SHARED_WORD,
		"a word in both lists should panic, naming it",
	);

	assertEquals(
		thrown.name,
		"Panic (AmbiguousWords)",
		"the panic's name should say that words are ambiguous",
	);

	assertEquals(
		thrown.cause,
		[SHARED_WORD],
		"the panic's cause should be the words in both lists",
	);
});
