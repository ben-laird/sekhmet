import { assertEquals, assertStrictEquals, assertThrows } from "@std/assert";
import { Err, Ok, type Outcome, Panicked } from "@/src/outcome/mini/core.ts";
import * as TestSubject from "@/src/outcome/mini/unwrap.ts";

/** The value {@linkcode ok} holds. */
const VALUE = 42;

/** The error {@linkcode failed} holds; its length is the computed fallback. */
const ERROR = "abc";

/** What unwrapOr() falls back to. */
const FALLBACK = 0;

/** The message an unwrap throws when the Outcome is the wrong variant. */
const UNWRAP_FAILED = "Outcome unwrap failed!";

/** An Ok of {@linkcode VALUE}. */
const ok: Outcome<number, string> = Ok(VALUE);

/** An Err of {@linkcode ERROR}. */
const failed: Outcome<number, string> = Err(ERROR);

/** Every extractor, each applied to `outcome`. */
function extractors(outcome: Outcome<number, string>): (() => unknown)[] {
	return [
		() => TestSubject.unwrap(outcome),
		() => TestSubject.expect(outcome, "message"),
		() => TestSubject.unwrapErr(outcome),
		() => TestSubject.expectErr(outcome, "message"),
		() => TestSubject.unwrapOr(outcome, FALLBACK),
		() => TestSubject.unwrapOrElse(outcome, (e) => e.length),
	];
}

Deno.test("unwrap() and expect() return Ok's value and throw on Err", () => {
	// Given: an Ok and an Err
	/** The message expect() throws with. */
	const EXPECTATION = "must be set";

	// When: unwrapping each
	const value = TestSubject.unwrap(ok);
	const expected = TestSubject.expect(ok, EXPECTATION);

	// Then: Ok yields its value, and Err throws the given message
	assertEquals(
		[value, expected],
		[VALUE, VALUE],
		"unwrap() and expect() should give Ok's value",
	);

	assertThrows(
		() => TestSubject.unwrap(failed),
		Error,
		UNWRAP_FAILED,
		"unwrap() should throw on an Err",
	);

	assertThrows(
		() => TestSubject.expect(failed, EXPECTATION),
		Error,
		EXPECTATION,
		"expect() should throw its message on an Err",
	);
});

Deno.test("unwrapErr() and expectErr() return Err's error and throw on Ok", () => {
	// Given: an Ok and an Err
	/** The message expectErr() throws with. */
	const EXPECTATION = "must fail";

	// When: unwrapping the error of each
	const error = TestSubject.unwrapErr(failed);
	const expected = TestSubject.expectErr(failed, EXPECTATION);

	// Then: Err yields its error, and Ok throws the given message
	assertEquals(
		[error, expected],
		[ERROR, ERROR],
		"unwrapErr() and expectErr() should give Err's error",
	);

	assertThrows(
		() => TestSubject.unwrapErr(ok),
		Error,
		UNWRAP_FAILED,
		"unwrapErr() should throw on an Ok",
	);

	assertThrows(
		() => TestSubject.expectErr(ok, EXPECTATION),
		Error,
		EXPECTATION,
		"expectErr() should throw its message on an Ok",
	);
});

Deno.test("unwrapOr() and unwrapOrElse() fall back only on Err", () => {
	// Given: an Ok and an Err

	// When: unwrapping each with a fallback
	const subject = [
		TestSubject.unwrapOr(ok, FALLBACK),
		TestSubject.unwrapOr(failed, FALLBACK),
		TestSubject.unwrapOrElse(ok, (e) => e.length),
		TestSubject.unwrapOrElse(failed, (e) => e.length),
	];

	// Then: Ok yields its value, and Err the fallback
	assertEquals(
		subject,
		[VALUE, FALLBACK, VALUE, ERROR.length],
		"Ok should give its value and Err the fallback",
	);
});

Deno.test("every extractor resumes a Panicked: it throws the payload unchanged", () => {
	// Given: a panic holding an Error
	/** How many extractors there are: unwrap, expect, their Err forms and the two fallbacks. */
	const EXTRACTORS = 6;

	const thrown = new RangeError("too big");
	const bug: Outcome<number, string> = Panicked(thrown);

	// When: extracting with every extractor
	const resumed = extractors(bug).map((extract) => {
		return assertThrows(extract, "every extractor should resume a Panicked");
	});

	// Then: each threw the payload itself; no fallback stood in for the bug
	for (const payload of resumed) {
		assertStrictEquals(
			payload,
			thrown,
			"each extractor should throw the payload itself",
		);
	}

	assertEquals(
		resumed.length,
		EXTRACTORS,
		"every extractor should have been tried",
	);
});
