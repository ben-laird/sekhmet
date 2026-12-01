/**
 * What `and`, `andThen`, `or` and `orElse` infer from a receiver that isn't
 * one plain `Result`: one a predicate narrowed, where a variant it can't be
 * leaves its type open, and a union that disagrees on a type the function
 * doesn't use.
 */

import { assert, assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { isolate } from "@/src/core/mini/isolate.ts";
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

Deno.test("a Result narrowed to an Ok leaves its error to the next one", async (t) => {
	await t.step("isOk, in an if", () => {
		// Given: a lookup narrowed to what it found
		const found = lookUp("a");

		assert(isOk(found), "the lookup should find something");

		// When: following it, by a Result and by a function
		const and = TestSubject.and(found, either<string, Denied>(Ok("b")));
		const andThen = TestSubject.andThen(found, (value) => {
			assertType<IsExact<typeof value, number>>(true);

			return value > 0 ? Ok("b") : Err(new Denied());
		});

		// Then: the next one's error is the result's
		assertType<IsExact<typeof and, Result<string, Denied>>>(true);
		assertType<IsExact<typeof andThen, Result<string, Denied>>>(true);

		assertEquals(
			[and, andThen],
			[Ok("b"), Ok("b")],
			"an Ok should be followed",
		);
	});

	await t.step("isOkAnd, in a ternary", () => {
		// Given: a lookup of one of two values
		const found: Result<1 | 2, NotFound> = either<1 | 2, NotFound>(Ok(1));

		// When: following it where it is an Ok of 1
		const followed = isOkAnd(found, (value): value is 1 => value === 1)
			? TestSubject.andThen(found, (value) => Ok<[1], Denied>([value]))
			: undefined;

		// Then: the callback is handed the 1, and the error is the next one's
		assertType<IsExact<typeof followed, Result<[1], Denied> | undefined>>(true);

		assertEquals(followed, Ok([1]), "an Ok should be followed");
	});

	await t.step("a fallback keeps the value", () => {
		// Given: a lookup narrowed to what it found
		const found = lookUp("a");

		assert(isOk(found), "the lookup should find something");

		// When: giving it a fallback
		const or = TestSubject.or(found, either<number, Denied>(Ok(2)));
		const orElse = TestSubject.orElse(found, (error) => {
			assertType<IsExact<typeof error, never>>(true);

			return either<number, Denied>(Ok(2));
		});

		// Then: the result is the value's type and the fallback's error
		assertType<IsExact<typeof or, Result<number, Denied>>>(true);
		assertType<IsExact<typeof orElse, Result<number, Denied>>>(true);

		assertEquals([or, orElse], [Ok(1), Ok(1)], "an Ok should be kept");
	});
});

Deno.test("a Result narrowed to an Err leaves its value to the fallback", async (t) => {
	await t.step("isErr, past an early return", () => {
		// Given: a lookup that is returned early unless it failed
		const recover = (found: Result<number, NotFound>) => {
			if (!isErr(found)) return undefined;

			return {
				or: TestSubject.or(found, either<string, Denied>(Ok("b"))),
				orElse: TestSubject.orElse(found, (error) => Ok(error.id)),
			};
		};

		// When: recovering one that failed
		const recovered = recover(lookUp(""));

		assert(recovered !== undefined, "the lookup should fail");
		const { or, orElse } = recovered;

		// Then: the fallback's value is the result's
		assertType<IsExact<typeof or, Result<string, Denied>>>(true);
		assertType<IsExact<typeof orElse, Result<string, never>>>(true);

		assertEquals([or, orElse], [Ok("b"), Ok("a")], "an Err should recover");
	});

	await t.step("isErrAnd", () => {
		// Given: a lookup that fails in one of two ways
		const found = either<number, NotFound | Denied>(Err(new NotFound()));
		const isMissing = (error: NotFound | Denied): error is NotFound => {
			return error instanceof NotFound;
		};

		assert(isErrAnd(found, isMissing), "the lookup should find nothing");

		// When: recovering it
		const recovered = TestSubject.orElse(found, (error) => Ok(error.id));

		// Then: the callback is handed the one error, and the value is its own
		assertType<IsExact<typeof recovered, Result<string, never>>>(true);

		assertEquals(recovered, Ok("a"), "an Err should recover");
	});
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

Deno.test("generic code narrows as concrete code does", () => {
	// Given: a function generic over both types
	const follow = <T, E, U, F>({
		first,
		next,
	}: {
		readonly first: Result<T, E>;
		readonly next: Result<U, F>;
	}) => (isOk(first) ? TestSubject.and(first, next) : undefined);

	// When: following a lookup
	const followed = follow({
		first: lookUp("a"),
		next: either<string, Denied>(Ok("b")),
	});

	// Then: the next one's types are the result's
	assertType<IsExact<typeof followed, Result<string, Denied> | undefined>>(
		true,
	);

	assertEquals(followed, Ok("b"), "an Ok should be followed");
});

Deno.test("a Result that enum core narrowed takes the next one's error", () => {
	// Given: a lookup isolated to what it found
	const found = lookUp("a");

	assert(isolate(found, "Ok"), "the lookup should find something");

	// When: following it
	const followed = TestSubject.and(found, either<string, Denied>(Ok("b")));

	// Then: the next one's error is the result's
	assertType<IsExact<typeof followed, Result<string, Denied>>>(true);

	assertEquals(followed, Ok("b"), "an Ok should be followed");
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
