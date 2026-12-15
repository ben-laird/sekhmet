/**
 * What `and`, `andThen`, `or` and `orElse` infer from a receiver that isn't
 * one plain `Result`: a union that disagrees on a type the function doesn't
 * use, and one a predicate narrowed, which is read as holding its variant's
 * type in both places. That falsely rejects some calls; it is accepted, and
 * pinned here (enum decision 6, D110 in docs/decisions/).
 */

import { assert, assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import * as TestSubject from "@/src/result/mini/combinators.ts";
import { Err, Ok, type Result } from "@/src/result/mini/core.ts";
import {
	isErr,
	isErrAnd,
	isOk,
	isOkAnd,
} from "@/src/result/mini/predicates.ts";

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

	// When: following it with another error, or its own, and by a function
	const and = (): unknown => {
		// @ts-expect-error: the narrowed Ok's number is taken for the error
		// too, so a Denied is rejected, though the Ok has no error (accepted)
		return TestSubject.and(found, Err(new Denied()));
	};
	const own = (): unknown => {
		// @ts-expect-error: the same, so even the lookup's own NotFound is
		return TestSubject.and(found, Err(new NotFound()));
	};
	const andThen = TestSubject.andThen(found, (value) => Ok(String(value)));
	const or = TestSubject.or(found, Ok(2));

	// Then: the error is the value's type, and a fallback keeps the value
	assertType<IsExact<typeof andThen, Result<string, number>>>(true);
	assertType<IsExact<typeof or, Result<number, never>>>(true);

	assertEquals(
		[typeof and, typeof own, andThen, or],
		["function", "function", Ok("1"), Ok(1)],
		"the rejected calls should only be written, and the Ok followed",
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

	// When: recovering it with another value, or with a default of its own
	const or = (): unknown => {
		// @ts-expect-error: the narrowed Err's NotFound is taken for the value
		// too, so a string is rejected, though the Err has no value (accepted)
		return TestSubject.or(failed, Ok("b"));
	};
	const orElse = (): unknown => {
		// @ts-expect-error: the same, through a callback
		return TestSubject.orElse(failed, (error) => Ok(error.id));
	};
	const orDefault = (): unknown => {
		// @ts-expect-error: the same, so even a number, the lookup's own value
		return TestSubject.or(failed, Ok(0));
	};
	const orElseDefault = (): unknown => {
		// @ts-expect-error: the same, through a callback
		return TestSubject.orElse(failed, () => Ok(0));
	};

	// Then: none compiles
	assertEquals(
		[typeof or, typeof orElse, typeof orDefault, typeof orElseDefault],
		["function", "function", "function", "function"],
		"the rejected calls should only be written, never called",
	);

	// When: naming the types
	const named = TestSubject.orElse<string, NotFound, never>(failed, (error) => {
		return Ok(error.id);
	});
	const defaulted = TestSubject.or<number, NotFound, never>(failed, Ok(0));

	// Then: the fallback's value is the result's
	assertType<IsExact<typeof named, Result<string, never>>>(true);
	assertType<IsExact<typeof defaulted, Result<number, never>>>(true);

	assertEquals([named, defaulted], [Ok("a"), Ok(0)], "an Err should recover");
});

Deno.test("a Result narrowed by isOkAnd or isErrAnd is read from its variant too", () => {
	// Given: lookups narrowed to a found 1, and to a NotFound
	const found = either<1 | 2, NotFound>(Ok(1));
	const failed = either<number, NotFound | Denied>(Err(new NotFound()));
	const isMissing = (error: NotFound | Denied): error is NotFound => {
		return error instanceof NotFound;
	};

	assert(
		isOkAnd(found, (value): value is 1 => value === 1),
		"the lookup should find 1",
	);

	assert(isErrAnd(failed, isMissing), "the lookup should find nothing");

	// When: following the 1 and recovering the NotFound
	const followed = TestSubject.andThen(found, (value) => Ok([value]));
	const kept = TestSubject.orElse(failed, (error) => Err(error));
	const denied = (): unknown => {
		// @ts-expect-error: the 1 is taken for the error too
		return TestSubject.andThen(found, () => Err(new Denied()));
	};
	const recovered = (): unknown => {
		// @ts-expect-error: the NotFound is taken for the value too
		return TestSubject.orElse(failed, (error) => Ok(error.id));
	};

	// Then: each holds the narrowed type in both places
	assertType<IsExact<typeof followed, Result<1[], 1>>>(true);
	assertType<IsExact<typeof kept, Result<NotFound, NotFound>>>(true);

	assertEquals(
		[followed, kept, typeof denied, typeof recovered],
		[Ok([1]), Err(new NotFound()), "function", "function"],
		"the accepted calls should run, and the others only be written",
	);
});

Deno.test("generic code that narrows can't follow, even with the error it shares", () => {
	// Given: a function generic over both types, whose next step shares E
	const follow = <T, E, U>({
		first,
		next,
	}: {
		readonly first: Result<T, E>;
		readonly next: Result<U, E>;
	}): Result<U, E> | undefined => {
		// @ts-expect-error: the narrowed Ok's T is taken for E too (accepted)
		return isOk(first) ? TestSubject.and(first, next) : undefined;
	};

	// When: naming the types
	const named = <T, E, U>({
		first,
		next,
	}: {
		readonly first: Result<T, E>;
		readonly next: Result<U, E>;
	}): Result<U, E> | undefined => {
		return isOk(first) ? TestSubject.and<T, E, U>(first, next) : undefined;
	};
	const followed = named({
		first: lookUp("a"),
		next: Ok<string, NotFound>("b"),
	});

	// Then: it compiles and follows the Ok
	assertType<IsExact<typeof followed, Result<string, NotFound> | undefined>>(
		true,
	);

	assertEquals(
		[typeof follow, followed],
		["function", Ok("b")],
		"the rejected function should only be written, and the named one run",
	);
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
