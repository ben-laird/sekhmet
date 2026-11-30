/**
 * How the `string` schema's options check and transform a string: length
 * bounds, a pattern, a prefix and suffix, trimming, Unicode normalization and
 * letter case, the order they run in, which failure is reported first, and
 * the types the options leave unchanged.
 */

import { Err, Ok } from "@sekhmet/enum/result/mini";
import { definePanicRuntime } from "@sekhmet/panic/mini";
import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import {
	InvalidFormat,
	InvalidType,
	type SchemaIssue,
	TooBig,
	TooSmall,
} from "@/src/core/mini/issue.ts";
import {
	type ErrorOf,
	type Input,
	type Output,
	parseSync,
} from "@/src/core/mini/schema.ts";
import { ParseError } from "@/src/parse-sync-error/mini/core.ts";
import { type StringSchemaOptions, string } from "./string.ts";
import type { LetterCase } from "./string-checks.ts";
import { EMAIL_PATTERN } from "./string-formats.ts";

const panics = definePanicRuntime();

Deno.test("minLength and maxLength bound a string's length inclusively", () => {
	/** The fewest characters the schema accepts. */
	const MIN_LENGTH = 2;

	/** The most characters the schema accepts. */
	const MAX_LENGTH = 4;

	/** A string exactly {@linkcode MIN_LENGTH} long. */
	const AT_MIN = "ab";

	/** A string exactly {@linkcode MAX_LENGTH} long. */
	const AT_MAX = "abcd";

	/** A string one shorter than {@linkcode MIN_LENGTH}. */
	const UNDER_MIN = "a";

	/** A string one longer than {@linkcode MAX_LENGTH}. */
	const OVER_MAX = "abcde";

	// Given: a string of 2 to 4 characters
	const schema = string({ minLength: MIN_LENGTH, maxLength: MAX_LENGTH });

	// When: parsing strings at, inside and beyond the bounds

	// Then: the bounds pass and the strings beyond fail with their issue
	assertEquals(
		parseSync(schema, { input: AT_MIN, panics }),
		Ok(AT_MIN),
		"a string at the minimum length should pass",
	);

	assertEquals(
		parseSync(schema, { input: AT_MAX, panics }),
		Ok(AT_MAX),
		"a string at the maximum length should pass",
	);

	assertEquals(
		parseSync(schema, { input: UNDER_MIN, panics }),
		Err(
			ParseError(
				TooSmall({
					input: UNDER_MIN,
					origin: "string",
					minimum: MIN_LENGTH,
					inclusive: true,
				}),
			),
		),
		"a string under the minimum length should fail with a TooSmall issue",
	);

	assertEquals(
		parseSync(schema, { input: OVER_MAX, panics }),
		Err(
			ParseError(
				TooBig({
					input: OVER_MAX,
					origin: "string",
					maximum: MAX_LENGTH,
					inclusive: true,
				}),
			),
		),
		"a string over the maximum length should fail with a TooBig issue",
	);
});

Deno.test("length counts UTF-16 code units", () => {
	/** The most code units the schema accepts. */
	const MAX_LENGTH = 1;

	/** One astral emoji, a single character but two UTF-16 code units. */
	const EMOJI = "\u{1F600}";

	// Given: a string of at most one character, and an astral emoji
	const schema = string({ maxLength: MAX_LENGTH });

	// When: parsing the emoji, which is two code units
	const result = parseSync(schema, { input: EMOJI, panics });

	// Then: it is too long
	assertEquals(
		result,
		Err(
			ParseError(
				TooBig({
					input: EMOJI,
					origin: "string",
					maximum: MAX_LENGTH,
					inclusive: true,
				}),
			),
		),
		"an astral emoji should count as two code units and fail a one-unit maximum",
	);
});

Deno.test("regex accepts matches and reports the pattern on a mismatch", () => {
	/** A pattern of lower-case letters, digits and dashes. */
	const SLUG_PATTERN = /^[a-z0-9-]+$/;

	/** A string {@linkcode SLUG_PATTERN} matches. */
	const SLUG = "a-slug";

	/** A string {@linkcode SLUG_PATTERN} doesn't match. */
	const NOT_A_SLUG = "Not a slug";

	// Given: a slug pattern
	const schema = string({ regex: SLUG_PATTERN });

	// When: parsing a slug and a non-slug

	// Then: the slug passes and the other fails with InvalidFormat
	assertEquals(
		parseSync(schema, { input: SLUG, panics }),
		Ok(SLUG),
		"a string matching the pattern should pass",
	);

	assertEquals(
		parseSync(schema, { input: NOT_A_SLUG, panics }),
		Err(
			ParseError(
				InvalidFormat({
					input: NOT_A_SLUG,
					format: "regex",
					pattern: SLUG_PATTERN,
				}),
			),
		),
		"a string not matching the pattern should fail with an InvalidFormat issue naming it",
	);
});

Deno.test("regex ignores a global pattern's lastIndex", () => {
	/** A string the global pattern matches. */
	const MATCHING = "a";

	// Given: a global pattern, which RegExp#test makes stateful
	const schema = string({ regex: /a/g });

	// When: parsing the same matching string repeatedly
	const results = [1, 2, 3].map(() => {
		return parseSync(schema, { input: MATCHING, panics });
	});

	// Then: every parse passes
	assertEquals(
		results,
		[Ok(MATCHING), Ok(MATCHING), Ok(MATCHING)],
		"every parse of a matching string should pass, whatever lastIndex the last left",
	);
});

Deno.test("startsWith and endsWith accept a string with the prefix and suffix", () => {
	/** The prefix the string must start with. */
	const PREFIX = "v";

	/** The suffix the string must end with. */
	const SUFFIX = ".json";

	/** A string with the prefix, the suffix and something between. */
	const WITH_BOTH = "v1.json";

	/** The prefix and the suffix alone. */
	const BARE_AFFIXES = "v.json";

	// Given: a string that must start with "v" and end with ".json"
	const schema = string({ startsWith: PREFIX, endsWith: SUFFIX });

	// When: parsing strings with both, and the bare affixes

	// Then: they pass unchanged
	assertEquals(
		parseSync(schema, { input: WITH_BOTH, panics }),
		Ok(WITH_BOTH),
		"a string with the prefix and the suffix should pass unchanged",
	);

	assertEquals(
		parseSync(schema, { input: BARE_AFFIXES, panics }),
		Ok(BARE_AFFIXES),
		"the prefix followed by the suffix alone should pass unchanged",
	);
});

Deno.test("startsWith and endsWith report InvalidFormat naming the check", () => {
	/** The prefix the string must start with. */
	const PREFIX = "v";

	/** The suffix the string must end with. */
	const SUFFIX = ".json";

	/** A string with the suffix but not the prefix. */
	const NO_PREFIX = "1.json";

	/** A string with the prefix but not the suffix. */
	const NO_SUFFIX = "v1.yaml";

	/** A string with neither the prefix nor the suffix. */
	const NEITHER = "1.yaml";

	// Given: a string that must start with "v" and end with ".json"
	const schema = string({ startsWith: PREFIX, endsWith: SUFFIX });

	// When: parsing strings missing the prefix, the suffix, or both

	// Then: each fails naming the first affix it lacks, prefix first
	assertEquals(
		parseSync(schema, { input: NO_PREFIX, panics }),
		Err(ParseError(InvalidFormat({ input: NO_PREFIX, format: "starts-with" }))),
		"a string missing the prefix should fail naming starts-with",
	);

	assertEquals(
		parseSync(schema, { input: NO_SUFFIX, panics }),
		Err(ParseError(InvalidFormat({ input: NO_SUFFIX, format: "ends-with" }))),
		"a string missing the suffix should fail naming ends-with",
	);

	assertEquals(
		parseSync(schema, { input: NEITHER, panics }),
		Err(ParseError(InvalidFormat({ input: NEITHER, format: "starts-with" }))),
		"a string missing both affixes should fail naming the prefix first",
	);
});

Deno.test("startsWith and endsWith compare code units, case-sensitively", () => {
	/** The prefix, in lower case. */
	const PREFIX = "http";

	/** A string with the prefix in upper case. */
	const UPPER_CASED = "HTTP://x";

	/** A string with the prefix as given. */
	const LOWER_CASED = "http://x";

	// Given: a prefix in lower case, and an empty suffix
	const schema = string({ startsWith: PREFIX, endsWith: "" });

	// When: parsing the prefix in upper case, and any string

	// Then: the case matters, and an empty affix always passes
	assertEquals(
		parseSync(schema, { input: UPPER_CASED, panics }),
		Err(
			ParseError(InvalidFormat({ input: UPPER_CASED, format: "starts-with" })),
		),
		"the prefix in another case should fail naming starts-with",
	);

	assertEquals(
		parseSync(schema, { input: LOWER_CASED, panics }),
		Ok(LOWER_CASED),
		"the prefix in its own case, with an empty suffix, should pass",
	);
});

Deno.test("startsWith and endsWith see the trimmed string", () => {
	// Given: a trimmed string with a prefix and a suffix
	const schema = string({ trim: true, startsWith: "<", endsWith: ">" });

	// When: parsing a padded tag
	const result = parseSync(schema, { input: "  <b>\n", panics });

	// Then: the affixes are checked after trimming
	assertEquals(
		result,
		Ok("<b>"),
		"a padded tag should pass its affixes once trimmed",
	);
});

Deno.test("trim removes surrounding whitespace before the checks", () => {
	/** The fewest characters the trimmed string may have. */
	const MIN_LENGTH = 1;

	// Given: a trimmed string of at least 1 character
	const schema = string({ trim: true, minLength: MIN_LENGTH });

	// When: parsing padded text and whitespace alone

	// Then: the text is trimmed, and the whitespace fails as empty
	assertEquals(
		parseSync(schema, { input: "\t hi \n", panics }),
		Ok("hi"),
		"padded text should come out trimmed",
	);

	assertEquals(
		parseSync(schema, { input: "   ", panics }),
		Err(
			ParseError(
				TooSmall({
					input: "",
					origin: "string",
					minimum: MIN_LENGTH,
					inclusive: true,
				}),
			),
		),
		"whitespace alone should trim to empty and fail the minimum length",
	);
});

Deno.test("normalize converts to the given Unicode form", () => {
	/** "é" as one code point, its NFC form. */
	const COMPOSED = "é";

	/** "é" as "e" and a combining acute accent, its NFD form. */
	const DECOMPOSED = "é";

	// Given: "é" composed (one code point) and decomposed (e + accent)
	const nfc = string({ normalize: "NFC" });

	// When: normalizing each to NFC, NFD and NFKC

	// Then: both become the same string in each form
	assertEquals(
		parseSync(nfc, { input: DECOMPOSED, panics }),
		Ok(COMPOSED),
		"NFC should compose a decomposed string",
	);

	assertEquals(
		parseSync(nfc, { input: COMPOSED, panics }),
		Ok(COMPOSED),
		"NFC should leave a composed string as it is",
	);

	assertEquals(
		parseSync(string({ normalize: "NFD" }), { input: COMPOSED, panics }),
		Ok(DECOMPOSED),
		"NFD should decompose a composed string",
	);

	assertEquals(
		parseSync(string({ normalize: "NFKC" }), { input: "ﬁ", panics }),
		Ok("fi"),
		"NFKC should expand a ligature into its letters",
	);
});

Deno.test("trim runs before normalize, and both before the checks", () => {
	/** The most characters the normalized string may have. */
	const MAX_LENGTH = 2;

	// Given: a trimmed, NFKC-normalized string of at most 2 characters
	const schema = string({
		trim: true,
		normalize: "NFKC",
		maxLength: MAX_LENGTH,
	});

	// When: parsing a padded ligature, which NFKC expands to two letters
	const result = parseSync(schema, { input: "  ﬁ ", panics });

	// Then: the output is trimmed and normalized, and fits the length
	assertEquals(
		result,
		Ok("fi"),
		"a padded ligature should be trimmed, then expanded, then fit the maximum",
	);
});

for (const { letterCase, input, expected } of [
	{ letterCase: "lower", input: "Ada LOVELACE", expected: "ada lovelace" },
	{ letterCase: "upper", input: "Ada lovelace", expected: "ADA LOVELACE" },
	{ letterCase: "lower", input: "ÉCOLE", expected: "école" },
	{ letterCase: "upper", input: "straße", expected: "STRASSE" },
	{ letterCase: "lower", input: "I", expected: "i" },
	{ letterCase: "upper", input: "123 -_", expected: "123 -_" },
] as const) {
	Deno.test(`case "${letterCase}" converts "${input}" to "${expected}"`, () => {
		// Given: a string converted to a letter case
		const schema = string({ case: letterCase });

		// When: parsing a string in mixed case
		const result = parseSync(schema, { input, panics });

		// Then: it is converted by Unicode's default (not the locale's) mapping
		assertEquals(
			result,
			Ok(expected),
			`case "${letterCase}" should convert "${input}" to "${expected}" by Unicode's default mapping`,
		);
	});
}

Deno.test("case runs after trim and normalize, and before the checks", () => {
	/** The prefix the upper-cased string must start with. */
	const PREFIX = "FI";

	/** The most characters the converted string may have. */
	const MAX_LENGTH = 4;

	// Given: a trimmed, NFKC-normalized, upper-cased string with a prefix
	const schema = string({
		trim: true,
		normalize: "NFKC",
		case: "upper",
		startsWith: PREFIX,
		maxLength: MAX_LENGTH,
	});

	// When: parsing a padded ligature word, and one without the prefix

	// Then: the ligature expands, then uppers, and the checks see the result
	assertEquals(
		parseSync(schema, { input: "  ﬁne ", panics }),
		Ok("FINE"),
		"a padded ligature word should be trimmed, expanded and upper-cased before the checks",
	);

	assertEquals(
		parseSync(schema, { input: "fun", panics }),
		Err(ParseError(InvalidFormat({ input: "FUN", format: "starts-with" }))),
		"a word without the prefix should fail on its upper-cased form",
	);
});

Deno.test("case can change a string's length before the length checks", () => {
	/** The most code units the converted string may have. */
	const MAX_LENGTH = 5;

	// Given: an upper-cased string of at most 5 code units
	const schema = string({ case: "upper", maxLength: MAX_LENGTH });

	// When: parsing a 5-letter word whose "ß" uppers to "SS"
	const result = parseSync(schema, { input: "straß", panics });

	// Then: the converted string is too long
	assertEquals(
		result,
		Err(
			ParseError(
				TooBig({
					input: "STRASS",
					origin: "string",
					maximum: MAX_LENGTH,
					inclusive: true,
				}),
			),
		),
		"a word that upper-cases past the maximum should fail with a TooBig issue on the converted string",
	);
});

Deno.test("coercion runs before the transforms and checks", () => {
	/** The fewest characters the converted string may have. */
	const MIN_LENGTH = 3;

	// Given: a coercing string of at least 3 characters
	const schema = string({ coerce: true, minLength: MIN_LENGTH });

	// When: parsing numbers that convert to long and short strings

	// Then: the check sees the converted string
	assertEquals(
		parseSync(schema, { input: 123, panics }),
		Ok("123"),
		"a number whose string is long enough should pass as that string",
	);

	assertEquals(
		parseSync(schema, { input: 12, panics }),
		Err(
			ParseError(
				TooSmall({
					input: "12",
					origin: "string",
					minimum: MIN_LENGTH,
					inclusive: true,
				}),
			),
		),
		"a number whose string is too short should fail with a TooSmall issue on that string",
	);
});

Deno.test("checks report the first failure: lengths, then format, then regex", () => {
	/** The fewest characters the string may have. */
	const MIN_LENGTH = 5;

	/** A pattern only strings starting with "x" match. */
	const PATTERN = /^x/;

	/** A string that fails every check, the length first. */
	const TOO_SHORT = "a@b";

	/** A string long enough that is not an email. */
	const NOT_AN_EMAIL = "not an email";

	/** An email that doesn't match {@linkcode PATTERN}. */
	const UNMATCHED_EMAIL = "ada@example.com";

	/** An email that matches {@linkcode PATTERN}. */
	const MATCHED_EMAIL = "xada@example.com";

	// Given: a string with a length, a format and a pattern
	const schema = string({
		minLength: MIN_LENGTH,
		format: "email",
		regex: PATTERN,
	});

	// When: parsing strings failing several checks

	// Then: the earliest check in the order is reported
	assertEquals(
		parseSync(schema, { input: TOO_SHORT, panics }),
		Err(
			ParseError(
				TooSmall({
					input: TOO_SHORT,
					origin: "string",
					minimum: MIN_LENGTH,
					inclusive: true,
				}),
			),
		),
		"a string failing every check should report the length first",
	);

	assertEquals(
		parseSync(schema, { input: NOT_AN_EMAIL, panics }),
		Err(
			ParseError(
				InvalidFormat({
					input: NOT_AN_EMAIL,
					format: "email",
					pattern: EMAIL_PATTERN,
				}),
			),
		),
		"a long enough non-email should report the format before the pattern",
	);

	assertEquals(
		parseSync(schema, { input: UNMATCHED_EMAIL, panics }),
		Err(
			ParseError(
				InvalidFormat({
					input: UNMATCHED_EMAIL,
					format: "regex",
					pattern: PATTERN,
				}),
			),
		),
		"an email not matching the pattern should report the pattern",
	);

	assertEquals(
		parseSync(schema, { input: MATCHED_EMAIL, panics }),
		Ok(MATCHED_EMAIL),
		"a string passing every check should pass unchanged",
	);
});

Deno.test("a non-string fails before any check or transform", () => {
	/** A value that is not a string. */
	const NOT_A_STRING = 5;

	// Given: a checked and transformed string schema
	const schema = string({ minLength: 1, trim: true, regex: /x/ });

	// When: parsing a non-string
	const result = parseSync(schema, { input: NOT_A_STRING, panics });

	// Then: the string schema's own issue is reported
	assertEquals(
		result,
		Err(ParseError(InvalidType({ input: NOT_A_STRING, expected: "string" }))),
		"a non-string should fail with an InvalidType issue before any check runs",
	);
});

Deno.test("string's options don't change its types", () => {
	// Given: a string schema with transforms and checks
	const schema = string({ trim: true, format: "uuid" });

	// When: reading its types

	// Then: it takes anything, gives a string and fails with a SchemaIssue
	assertType<IsExact<Input<typeof schema>, unknown>>(true);
	assertType<IsExact<Output<typeof schema>, string>>(true);
	assertType<IsExact<ErrorOf<typeof schema>, SchemaIssue>>(true);
});

Deno.test("case takes one of two letter cases", () => {
	// Given: the case option's type

	// When: reading it

	// Then: it is "lower" or "upper", and nothing else
	assertType<IsExact<LetterCase, "lower" | "upper">>(true);
	assertType<IsExact<StringSchemaOptions["case"], LetterCase | undefined>>(
		true,
	);

	// @ts-expect-error: title case is not a letter case
	const title: StringSchemaOptions = { case: "title" };

	// Reading `title` keeps the rejected line from being an unused binding.
	assertEquals(
		title.case,
		"title",
		"the rejected options should still hold the case they were written with",
	);
});

Deno.test("checks report the first failure: lengths, then affixes, then format", () => {
	/** The most characters the string may have. */
	const MAX_LENGTH = 20;

	/** A string over {@linkcode MAX_LENGTH} that fails every check. */
	const TOO_LONG = "b@example.org-and-more";

	/** A short enough string without the prefix or the suffix. */
	const NO_PREFIX = "b@example.org";

	/** A string with the prefix but not the suffix. */
	const NO_SUFFIX = "a@example.org";

	/** A string with both affixes that is not an email. */
	const NOT_AN_EMAIL = "a@.com";

	// Given: a string with a length, a prefix, a suffix and a format
	const schema = string({
		maxLength: MAX_LENGTH,
		startsWith: "a",
		endsWith: ".com",
		format: "email",
	});

	// When: parsing strings failing several checks

	// Then: the earliest check in the order is reported
	assertEquals(
		parseSync(schema, { input: TOO_LONG, panics }),
		Err(
			ParseError(
				TooBig({
					input: TOO_LONG,
					origin: "string",
					maximum: MAX_LENGTH,
					inclusive: true,
				}),
			),
		),
		"a string failing every check should report the length first",
	);

	assertEquals(
		parseSync(schema, { input: NO_PREFIX, panics }),
		Err(ParseError(InvalidFormat({ input: NO_PREFIX, format: "starts-with" }))),
		"a short enough string should report a missing prefix before the suffix and format",
	);

	assertEquals(
		parseSync(schema, { input: NO_SUFFIX, panics }),
		Err(ParseError(InvalidFormat({ input: NO_SUFFIX, format: "ends-with" }))),
		"a string with the prefix should report a missing suffix before the format",
	);

	assertEquals(
		parseSync(schema, { input: NOT_AN_EMAIL, panics }),
		Err(
			ParseError(
				InvalidFormat({
					input: NOT_AN_EMAIL,
					format: "email",
					pattern: EMAIL_PATTERN,
				}),
			),
		),
		"a string with both affixes should report the format last",
	);
});
