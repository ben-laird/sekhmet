/**
 * A known bug, not a promise: main `Result`'s `and`, `andThen`, `or` and
 * `orElse` accept a step of the wrong type in un-annotated generic code, after
 * they accepted a right one (#285). When a step below stops compiling, the bug
 * is fixed: delete this file, and its passage in `docs/decisions/enum.md`.
 */

import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Err, Ok, type Result } from "./mod.ts";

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

Deno.test("known bug (#285): a wrong value is accepted after a right one, and alone it isn't", () => {
	// Given: a step of another type parameter, with nothing else off its
	// receiver
	const alone = <T, U, E>(
		result: Result<T, E>,
		error: E,
		other: Result<U, E>,
	): unknown => [
		// @ts-expect-error: U isn't T
		result.or(Err(error)).or(other),
		// @ts-expect-error: U isn't T
		result.orElse((held) => Err(held)).orElse(() => other),
	];

	// Given: the same steps, each after one that fits
	const or = <T, U, E>(
		result: Result<T, E>,
		error: E,
		next: Result<T, E>,
		other: Result<U, E>,
	) => {
		const kept = result.or(Err(error));
		const first = kept.or(next);
		const second = kept.or(other);

		return { first, second };
	};
	const orElse = <T, U, E>(
		result: Result<T, E>,
		next: () => Result<T, E>,
		other: () => Result<U, E>,
	) => {
		const kept = result.orElse((held) => Err(held));
		const first = kept.orElse(next);
		const second = kept.orElse(other);

		return { first, second };
	};

	// When: the wrong ones are called with a number's receiver and a string
	const missing = Err<number, NotFound>(new NotFound());
	const right = Ok<number, NotFound>(1);
	const wrong = Ok<string, NotFound>("text");
	const results = [
		or(missing, new NotFound(), right, wrong).second,
		orElse(
			missing,
			() => right,
			() => wrong,
		).second,
	];

	// Then: each is typed as a number, and holds the string
	assertType<IsExact<typeof results, Result<number, NotFound>[]>>(true);

	assertEquals(
		results.map((result) => typeof result.unwrap()),
		["string", "string"],
		"each wrong value should be held while #285 is open",
	);

	assertEquals(typeof alone, "function", "it should only be written");
});

Deno.test("known bug (#285): a wrong error is accepted after a right one, and alone it isn't", () => {
	// Given: a step of another type parameter, with nothing else off its
	// receiver
	const alone = <T, E, F>(
		result: Result<T, E>,
		value: T,
		other: Result<T, F>,
	): unknown => [
		// @ts-expect-error: F isn't E
		result.and(Ok(value)).and(other),
		// @ts-expect-error: F isn't E
		result.andThen((held) => Ok(held)).andThen(() => other),
	];

	// Given: the same steps, each after one that fits
	const and = <T, E, F>(
		result: Result<T, E>,
		value: T,
		next: Result<T, E>,
		other: Result<T, F>,
	) => {
		const kept = result.and(Ok(value));
		const first = kept.and(next);
		const second = kept.and(other);

		return { first, second };
	};
	const andThen = <T, E, F>(
		result: Result<T, E>,
		next: () => Result<T, E>,
		other: () => Result<T, F>,
	) => {
		const kept = result.andThen((held) => Ok(held));
		const first = kept.andThen(next);
		const second = kept.andThen(other);

		return { first, second };
	};

	// When: the wrong ones are called with a NotFound's receiver and a Denied
	const right = Ok<number, NotFound>(1);
	const wrong = Err<number, Denied>(new Denied());
	const results = [
		and(right, 1, right, wrong).second,
		andThen(
			right,
			() => right,
			() => wrong,
		).second,
	];

	// Then: each is typed as a NotFound, and holds the Denied
	assertType<IsExact<typeof results, Result<number, NotFound>[]>>(true);

	assertEquals(
		results.map((result) => result.unwrapErr() instanceof Denied),
		[true, true],
		"each wrong error should be held while #285 is open",
	);

	assertEquals(typeof alone, "function", "it should only be written");
});

Deno.test("known bug (#285): an annotation on the function's result rejects the wrong one", () => {
	// Given: a function with both steps that says what it returns
	const annotated = <T, U, E>(
		result: Result<T, E>,
		next: () => Result<T, E>,
		other: () => Result<U, E>,
	): Result<T, E>[] => {
		const kept = result.orElse((held) => Err(held));
		const first = kept.orElse(next);
		const second = kept.orElse(other);

		return [
			first,
			// @ts-expect-error: U isn't T, whatever the call accepted
			second,
		];
	};

	// When: it is only written
	const kind = typeof annotated;

	// Then: the wrong one didn't fit the annotation
	assertEquals(kind, "function", "it should only be written");
});
