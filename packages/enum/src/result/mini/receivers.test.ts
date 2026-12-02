/**
 * What `and`, `andThen`, `or` and `orElse` infer from a receiver that isn't
 * one plain `Result`: a union that disagrees on a type the function doesn't
 * use, and one a predicate narrowed, which is read as holding its variant's
 * type in both places. That falsely rejects some calls; it is accepted, and
 * pinned here (docs/decisions/enum.md).
 */

import { assert, assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import * as TestSubject from "@/src/result/mini/combinators.ts";
import { Err, Ok, type Result } from "@/src/result/mini/core.ts";
import { isErr, isOk } from "@/src/result/mini/predicates.ts";

/** A lookup's error: nothing has the id. */
class NotFound {
	/** The id looked up */
	readonly id = "a";
}

/** A lookup's error: the caller may not read it. */
class Denied {
	/** Who asked */
	readonly user = "b";
}

/** A lookup of an id, which finds 1 under every id but `""`. */
function lookUp(id: string): Result<number, NotFound> {
	return id === "" ? Err(new NotFound()) : Ok(1);
}

/** A Result whose types are the caller's. */
function either<T, E>(result: Result<T, E>): Result<T, E> {
	return result;
}

Deno.test("a Result narrowed to an Ok is read as holding its value in both places", () => {
	// Given: a lookup narrowed to what it found
	const found = lookUp("a");

	assert(isOk(found), "the lookup should find something");

	// When: following it with another error, and by a function
	const and = (): unknown => {
		// @ts-expect-error: the narrowed Ok's number is taken for the error
		// too, so a Denied is rejected, though the Ok has no error (accepted)
		return TestSubject.and(found, Err(new Denied()));
	};
	const andThen = TestSubject.andThen(found, (value) => Ok(String(value)));
	const or = TestSubject.or(found, Ok(2));

	// Then: the error is the value's type, and a fallback keeps the value
	assertType<IsExact<typeof andThen, Result<string, number>>>(true);
	assertType<IsExact<typeof or, Result<number, never>>>(true);

	assertEquals(
		[typeof and, andThen, or],
		["function", Ok("1"), Ok(1)],
		"the rejected call should only be written, and the Ok followed",
	);

	// When: naming the types
	const named = TestSubject.and<number, Denied, string>(
		found,
		either<string, Denied>(Ok("b")),
	);

	// Then: the next one's error is the result's
	assertType<IsExact<typeof named, Result<string, Denied>>>(true);

	assertEquals(named, Ok("b"), "an Ok should be followed");
});

Deno.test("a Result narrowed to an Err is read as holding its error in both places", () => {
	// Given: a lookup narrowed to its failure
	const failed = lookUp("");

	assert(isErr(failed), "the lookup should fail");

	// When: recovering it with another value
	const or = (): unknown => {
		// @ts-expect-error: the narrowed Err's NotFound is taken for the value
		// too, so a string is rejected, though the Err has no value (accepted)
		return TestSubject.or(failed, Ok("b"));
	};
	const orElse = (): unknown => {
		// @ts-expect-error: the same, through a callback
		return TestSubject.orElse(failed, (error) => Ok(error.id));
	};

	// Then: neither compiles
	assertEquals(
		[typeof or, typeof orElse],
		["function", "function"],
		"the rejected calls should only be written, never called",
	);

	// When: naming the types
	const named = TestSubject.orElse<string, NotFound, never>(failed, (error) => {
		return Ok(error.id);
	});

	// Then: the fallback's value is the result's
	assertType<IsExact<typeof named, Result<string, never>>>(true);

	assertEquals(named, Ok("a"), "an Err should recover");
});

Deno.test("a narrowed Result still shares the type its variant holds", () => {
	// Given: lookups narrowed to each variant
	const found = lookUp("a");
	const failed = lookUp("");

	assert(isOk(found) && isErr(failed), "one should find, and one fail");

	// When: giving the Ok a fallback of another value, and following the Err
	// with another error
	// @ts-expect-error: a string isn't a number
	const or = (): unknown => TestSubject.or(found, Ok("b"));
	const and = (): unknown => {
		// @ts-expect-error: a Denied isn't a NotFound
		return TestSubject.and(failed, Err(new Denied()));
	};

	// Then: neither compiles
	assertEquals(
		[typeof or, typeof and],
		["function", "function"],
		"the mismatches should only be written, never called",
	);
});

Deno.test("a union of Results may disagree on a type the function doesn't use", () => {
	// Given: a Result of one of two values, and one of one of two errors
	const values = (
		first: boolean,
	): Result<number, NotFound> | Result<Date, NotFound> => {
		return first ? Ok(1) : Ok(new Date(0));
	};
	const errors = (
		first: boolean,
	): Result<number, NotFound> | Result<number, Denied> => {
		return first ? Err(new NotFound()) : Err(new Denied());
	};

	// When: following the values, and giving the errors a fallback
	const and = TestSubject.and(values(true), Ok("b"));
	const or = TestSubject.or(errors(true), Ok(2));

	// Then: each shares what the two agree on
	assertType<IsExact<typeof and, Result<string, NotFound>>>(true);
	assertType<IsExact<typeof or, Result<number, never>>>(true);

	// Then: what the function uses must agree
	const unrelated = [
		// @ts-expect-error: a Denied isn't a NotFound
		(): unknown => TestSubject.and(errors(true), Ok("b")),
		// @ts-expect-error: a Date isn't a number
		(): unknown => TestSubject.or(values(true), Ok(2)),
		// @ts-expect-error: a Date isn't a number, and the callback is handed it
		(): unknown => TestSubject.andThen(values(true), (value) => Ok(value)),
	];

	assertEquals(
		[and, or, unrelated.length],
		[Ok("b"), Ok(2), 3],
		"the agreeing calls should run, and the others only be written",
	);
});

Deno.test("an unused type is still a type argument", () => {
	// Given: two Results

	// When: naming every type
	const and = TestSubject.and<number, NotFound, string>(lookUp("a"), Ok("b"));
	const or = TestSubject.or<number, NotFound, Denied>(
		lookUp(""),
		Err(new Denied()),
	);

	// Then: each is accepted in its position
	assertType<IsExact<typeof and, Result<string, NotFound>>>(true);
	assertType<IsExact<typeof or, Result<number, Denied>>>(true);

	assertEquals(
		[and, or],
		[Ok("b"), Err(new Denied())],
		"the calls should run as they do unannotated",
	);
});
