/**
 * What `and`, `andThen`, `or`, `orElse` and `recover` infer from an `Outcome`
 * a predicate narrowed, where a variant it can't be leaves its type open, and
 * from a union that disagrees on a type the function doesn't use.
 */

import { type Either, Right } from "@sekhmet/enum/either/mini/core";
import * as result from "@sekhmet/enum/result/mini/core";
import { assert, assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import * as TestSubject from "@/src/outcome/mini/combinators.ts";
import { Err, Ok, type Outcome, Panicked } from "@/src/outcome/mini/core.ts";
import { recover } from "@/src/outcome/mini/panic.ts";
import { isErr, isOk, isPanicked } from "@/src/outcome/mini/predicates.ts";

/** An expected error. */
class NotFound {
	/** The id looked up */
	readonly id = "a";
}

/** Another expected error. */
class Denied {
	/** Who asked */
	readonly user = "b";
}

/** A panic's payload. */
class Crash {
	/** What crashed */
	readonly at = "c";
}

/** An Outcome whose types are the caller's. */
function either<T, E, P>(outcome: Outcome<T, E, P>): Outcome<T, E, P> {
	return outcome;
}

Deno.test("an Outcome narrowed to an Ok leaves its failures to the next one", () => {
	// Given: an Outcome narrowed to an Ok
	const ran = either<number, NotFound, Crash>(Ok(1));

	assert(isOk(ran), "it should be an Ok");

	// When: following it
	const and = TestSubject.and(ran, either<string, Denied, Date>(Ok("b")));
	const andThen = TestSubject.andThen(ran, (value) => {
		assertType<IsExact<typeof value, number>>(true);

		return value > 0 ? Ok("b") : Err(new Denied());
	});

	// Then: the next one's failures are the result's
	assertType<IsExact<typeof and, Outcome<string, Denied, Date>>>(true);
	assertType<IsExact<typeof andThen, Outcome<string, Denied, never>>>(true);

	assertEquals([and, andThen], [Ok("b"), Ok("b")], "an Ok should be followed");
});

Deno.test("an Outcome narrowed to an Err leaves its value to the fallback", () => {
	// Given: an Outcome narrowed to an Err
	const ran = either<number, NotFound, Crash>(Err(new NotFound()));

	assert(isErr(ran), "it should be an Err");

	// When: recovering it
	const or = TestSubject.or(ran, either<string, Denied, Date>(Ok("b")));
	const orElse = TestSubject.orElse(ran, (error) => Ok(error.id));

	// Then: the fallback's types are the result's
	assertType<IsExact<typeof or, Outcome<string, Denied, Date>>>(true);
	assertType<IsExact<typeof orElse, Outcome<string, never, never>>>(true);

	assertEquals([or, orElse], [Ok("b"), Ok("a")], "an Err should recover");
});

Deno.test("an Outcome narrowed to a Panicked leaves its value to the handler", () => {
	// Given: an Outcome narrowed to a Panicked
	const ran = either<number, NotFound, Crash>(Panicked(new Crash()));

	assert(isPanicked(ran), "it should be a Panicked");

	// When: recovering it, and following it
	const recovered = recover(ran, (payload) => result.Err(payload.at));
	const followed = TestSubject.and(ran, Ok("b"));

	// Then: nothing but the handler's error, and the payload, is left
	const error: Outcome<never, Either<NotFound, string>, never> = recovered;
	assertType<IsExact<typeof followed, Outcome<string, never, Crash>>>(true);

	assertEquals(error, Err(Right("c")), "the handler's error should be a Right");

	assertEquals(
		followed,
		Panicked(new Crash()),
		"a Panicked should pass through",
	);
});

Deno.test("a union of Outcomes may disagree on a type the function doesn't use", () => {
	// Given: an Outcome of one of two values, and one of one of two errors
	const values = (
		first: boolean,
	): Outcome<number, NotFound, Crash> | Outcome<Date, NotFound, Crash> => {
		return first ? Ok(1) : Ok(new Date(0));
	};
	const errors = (
		first: boolean,
	): Outcome<number, NotFound, Crash> | Outcome<number, Denied, Crash> => {
		return first ? Err(new NotFound()) : Err(new Denied());
	};

	// When: following the values, and giving the errors a fallback
	const and = TestSubject.and(values(true), Ok("b"));
	const or = TestSubject.or(errors(true), Ok(2));

	// Then: each shares what the two agree on
	assertType<IsExact<typeof and, Outcome<string, NotFound, Crash>>>(true);
	assertType<IsExact<typeof or, Outcome<number, never, Crash>>>(true);

	assertEquals([and, or], [Ok("b"), Ok(2)], "the calls should run");
});
