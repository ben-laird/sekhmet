/**
 * `unwrap` reads an `Outcome`'s `Ok` value and rethrows a `Panicked`
 * payload; a fallback for an expected error goes on the inner `Result`.
 */

import * as result from "@sekhmet/enum/result/mini";
import { assertEquals, assertStrictEquals, assertThrows } from "@std/assert";
import { Ok, type Outcome, Panicked } from "@/src/outcome/mini/core.ts";
import * as TestSubject from "@/src/outcome/mini/unwrap.ts";

Deno.test("unwrap() returns Ok's value", () => {
	// Given: an Ok
	/** The value the Ok holds. */
	const VALUE = 42;

	const ok: Outcome<number> = Ok(VALUE);

	// When: unwrapping it
	const subject = TestSubject.unwrap(ok);

	// Then: the value comes back
	assertEquals(subject, VALUE, "unwrap() should return Ok's value");
});

Deno.test("unwrap() resumes a Panicked: it throws the payload unchanged", () => {
	// Given: a panic holding an Error
	const thrown = new RangeError("too big");
	const bug: Outcome<number> = Panicked(thrown);

	// When: unwrapping it
	const resumed = assertThrows(
		() => TestSubject.unwrap(bug),
		"unwrap() should resume a Panicked",
	);

	// Then: the payload itself was thrown
	assertStrictEquals(
		resumed,
		thrown,
		"unwrap() should throw the payload itself",
	);
});

Deno.test("a fallback for fallible work goes on the Result unwrap() returns", () => {
	// Given: fallible work that returned an Err, and fallible work that panicked
	/** What the caller falls back to for an expected error. */
	const FALLBACK = 0;

	const failed: Outcome<result.Result<number, string>> = Ok(result.Err("e"));
	const thrown = new Error("bug");
	const bug: Outcome<result.Result<number, string>> = Panicked(thrown);

	// When: unwrapping each, then falling back on the Result
	const fellBack = result.unwrapOr(TestSubject.unwrap(failed), FALLBACK);
	const resumed = assertThrows(
		() => result.unwrapOr(TestSubject.unwrap(bug), FALLBACK),
		"the panic should be resumed before the fallback is reached",
	);

	// Then: the returned Err falls back, and the bug is never replaced
	assertEquals(
		fellBack,
		FALLBACK,
		"an expected error should fall back on the Result",
	);

	assertStrictEquals(
		resumed,
		thrown,
		"a panic should be thrown again, never replaced by the fallback",
	);
});
