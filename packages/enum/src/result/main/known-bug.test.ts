/**
 * A known bug, not a promise: main `Result`'s `and`, `andThen`, `or` and
 * `orElse` accept a step of the wrong type in un-annotated generic code, after
 * they accepted a right one (#285). When `deno check` rejects a step below, the
 * bug is fixed: delete this file, and the bug's passages in
 * `docs/decisions/enum.md` and the package's `docs/concepts.md`.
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

/** A receiver that holds a `T`, and steps off it, one of which gives a `U`. */
interface ValueSteps<T, U, E> {
	/** The receiver */
	readonly result: Result<T, E>;
	/** An error, whose `Err` leaves the value open */
	readonly error: E;
	/** The step that fits */
	readonly next: Result<T, E>;
	/** The step that doesn't */
	readonly other: Result<U, E>;
}

/** A receiver that fails with an `E`, and steps off it, one of which gives an `F`. */
interface ErrorSteps<T, E, F> {
	/** The receiver */
	readonly result: Result<T, E>;
	/** A value, whose `Ok` leaves the error open */
	readonly value: T;
	/** The step that fits */
	readonly next: Result<T, E>;
	/** The step that doesn't */
	readonly other: Result<T, F>;
}

Deno.test("known bug (#285): a wrong value is accepted after a right one, and alone it isn't", () => {
	// Given: a step of another type parameter, with nothing else off its
	// receiver
	const alone = <T, U, E>({
		result,
		error,
		other,
	}: ValueSteps<T, U, E>): unknown => [
		// @ts-expect-error: U isn't T
		result.or(Err(error)).or(other),
		// @ts-expect-error: U isn't T
		result.orElse((held) => Err(held)).orElse(() => other),
	];

	// Given: the same steps, each after one that fits
	const or = <T, U, E>({ result, error, next, other }: ValueSteps<T, U, E>) => {
		const kept = result.or(Err(error));
		const first = kept.or(next);
		const second = kept.or(other);

		return { first, second };
	};
	const orElse = <T, U, E>({ result, next, other }: ValueSteps<T, U, E>) => {
		const kept = result.orElse((held) => Err(held));
		const first = kept.orElse(() => next);
		const second = kept.orElse(() => other);

		return { first, second };
	};

	// When: the wrong ones are called with a number's receiver and a string
	const steps: ValueSteps<number, string, NotFound> = {
		result: Err<number, NotFound>(new NotFound()),
		error: new NotFound(),
		next: Ok<number, NotFound>(1),
		other: Ok<string, NotFound>("text"),
	};
	const results = [or(steps).second, orElse(steps).second];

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
	const alone = <T, E, F>({
		result,
		value,
		other,
	}: ErrorSteps<T, E, F>): unknown => [
		// @ts-expect-error: F isn't E
		result.and(Ok(value)).and(other),
		// @ts-expect-error: F isn't E
		result.andThen((held) => Ok(held)).andThen(() => other),
	];

	// Given: the same steps, each after one that fits
	const and = <T, E, F>({
		result,
		value,
		next,
		other,
	}: ErrorSteps<T, E, F>) => {
		const kept = result.and(Ok(value));
		const first = kept.and(next);
		const second = kept.and(other);

		return { first, second };
	};
	const andThen = <T, E, F>({ result, next, other }: ErrorSteps<T, E, F>) => {
		const kept = result.andThen((held) => Ok(held));
		const first = kept.andThen(() => next);
		const second = kept.andThen(() => other);

		return { first, second };
	};

	// When: the wrong ones are called with a NotFound's receiver and a Denied
	const steps: ErrorSteps<number, NotFound, Denied> = {
		result: Ok<number, NotFound>(1),
		value: 1,
		next: Ok<number, NotFound>(1),
		other: Err<number, Denied>(new Denied()),
	};
	const results = [and(steps).second, andThen(steps).second];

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
	const annotated = <T, U, E>({
		result,
		next,
		other,
	}: ValueSteps<T, U, E>): Result<T, E>[] => {
		const kept = result.orElse((held) => Err(held));
		const first = kept.orElse(() => next);
		const second = kept.orElse(() => other);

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
