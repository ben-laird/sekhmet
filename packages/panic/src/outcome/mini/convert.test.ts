/**
 * Converting an `Outcome`: `intoInner` reads one that can't panic, and
 * `panicResult` turns any `Outcome<T, P>` into a `Result<T, P>`.
 */

import * as result from "@sekhmet/enum/result/mini/core";
import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import * as TestSubject from "@/src/outcome/mini/convert.ts";
import { Ok, type Outcome, Panicked } from "@/src/outcome/mini/core.ts";

Deno.test("intoInner() returns the value of an Outcome that can't panic", () => {
	// Given: an Outcome whose payload type is never
	/** The value the Ok holds. */
	const VALUE = 1;

	const outcome: Outcome<number, never> = Ok(VALUE);

	// When: taking its value
	const subject = TestSubject.intoInner(outcome);

	// Then: the value comes back, typed without a panic
	assertEquals(subject, VALUE, "intoInner() should return the Ok value");
	assertType<IsExact<typeof subject, number>>(true);
});

Deno.test("intoInner() rejects a receiver that may hold a panic", () => {
	// Given: an Outcome whose payload type is unknown
	const outcome: Outcome<number> = Panicked("p");

	// When: the call is only type-checked, never run
	const check = (): number => {
		// @ts-expect-error: a payload type other than never rules intoInner() out
		return TestSubject.intoInner(outcome);
	};

	// Then: the call above is a type error
	assertEquals(
		typeof check,
		"function",
		"the rejected call should only be type-checked",
	);
});

Deno.test("panicResult() makes the payload the Result's error", () => {
	// Given: an Ok and a Panicked
	/** The value the Ok holds. */
	const VALUE = 1;

	/** The payload the Panicked holds. */
	const PAYLOAD = "p";

	const cases: Outcome<number, string>[] = [Ok(VALUE), Panicked(PAYLOAD)];

	// When: converting each
	const subject = cases.map(TestSubject.panicResult);

	// Then: Ok stays Ok and the payload becomes the Err
	assertEquals(
		subject,
		[result.Ok(VALUE), result.Err(PAYLOAD)],
		"panicResult() should keep Ok and make the payload the Err",
	);
	assertType<IsExact<(typeof subject)[number], result.Result<number, string>>>(
		true,
	);
});

Deno.test("panicResult() of fallible work nests the Result inside", () => {
	// Given: fallible work that returned an Err, and one that panicked
	/** The error the work returned. */
	const RETURNED = "not found";

	/** The payload the panic holds. */
	const PAYLOAD = "p";

	const cases: Outcome<result.Result<number, string>, string>[] = [
		Ok(result.Err(RETURNED)),
		Panicked(PAYLOAD),
	];

	// When: converting each
	const subject = cases.map(TestSubject.panicResult);

	// Then: the returned Err is inside an Ok, the payload outside
	assertEquals(
		subject,
		[result.Ok(result.Err(RETURNED)), result.Err(PAYLOAD)],
		"the returned Err should nest in an Ok and the payload be the outer Err",
	);
});
