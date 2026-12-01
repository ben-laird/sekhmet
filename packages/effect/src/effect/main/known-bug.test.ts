/**
 * A known bug, not a promise: main `Effect`'s `and`, `andThen`, `or` and
 * `orElse` accept a step of the wrong type in un-annotated generic code, after
 * they accepted a right one (#285). When a step below stops compiling, the bug
 * is fixed: delete this file, and its passage in `docs/decisions/enum.md`.
 */

import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { type Effect, Failure, Success } from "./mod.ts";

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
	const alone = <I, T, U, E>(
		effect: Effect<I, T, E>,
		error: E,
		otherBy: Effect<E, U, E>,
		other: () => Effect<I, U, E>,
	): unknown => [
		// @ts-expect-error: U isn't T
		effect.or(Failure(error)).or(otherBy),
		// @ts-expect-error: U isn't T
		effect.orElse((held) => Failure(held)).orElse(other),
	];

	// Given: the same steps, each after one that fits
	const or = <I, T, U, E>(
		effect: Effect<I, T, E>,
		error: E,
		next: Effect<E, T, E>,
		other: Effect<E, U, E>,
	) => {
		const kept = effect.or(Failure(error));
		const first = kept.or(next);
		const second = kept.or(other);

		return { first, second };
	};
	const orElse = <I, T, U, E>(
		effect: Effect<I, T, E>,
		next: () => Effect<I, T, E>,
		other: () => Effect<I, U, E>,
	) => {
		const kept = effect.orElse((held) => Failure(held));
		const first = kept.orElse(next);
		const second = kept.orElse(other);

		return { first, second };
	};

	// When: the wrong ones are called with a number's receiver and a string
	const right = Success<number, NotFound>(1);
	const wrong = Success<string, NotFound>("text");
	const effects = [
		or(right, new NotFound(), right, wrong).second,
		orElse(
			right,
			() => right,
			() => wrong,
		).second,
	];

	// Then: each is typed as a number's
	assertType<IsExact<typeof effects, Effect<unknown, number, NotFound>[]>>(
		true,
	);

	assertEquals(
		[typeof alone, effects.length],
		["function", 2],
		"each wrong step should be accepted while #285 is open",
	);
});

Deno.test("known bug (#285): a wrong error is accepted after a right one, and alone it isn't", () => {
	// Given: a step of another type parameter, with nothing else off its
	// receiver
	const alone = <I, T, E, F>(
		effect: Effect<I, T, E>,
		value: T,
		otherBy: Effect<T, T, F>,
		other: () => Effect<I, T, F>,
	): unknown => [
		// @ts-expect-error: F isn't E
		effect.and(Success(value)).and(otherBy),
		// @ts-expect-error: F isn't E
		effect.andThen((held) => Success(held)).andThen(other),
	];

	// Given: the same steps, each after one that fits
	const and = <I, T, E, F>(
		effect: Effect<I, T, E>,
		value: T,
		next: Effect<T, T, E>,
		other: Effect<T, T, F>,
	) => {
		const kept = effect.and(Success(value));
		const first = kept.and(next);
		const second = kept.and(other);

		return { first, second };
	};
	const andThen = <I, T, E, F>(
		effect: Effect<I, T, E>,
		next: () => Effect<I, T, E>,
		other: () => Effect<I, T, F>,
	) => {
		const kept = effect.andThen((held) => Success(held));
		const first = kept.andThen(next);
		const second = kept.andThen(other);

		return { first, second };
	};

	// When: the wrong ones are called with a NotFound's receiver and a Denied
	const right = Success<number, NotFound>(1);
	const wrong = Failure<number, Denied>(new Denied());
	const effects = [
		and(right, 1, right, wrong).second,
		andThen(
			right,
			() => right,
			() => wrong,
		).second,
	];

	// Then: each is typed as a NotFound's
	assertType<IsExact<typeof effects, Effect<unknown, number, NotFound>[]>>(
		true,
	);

	assertEquals(
		[typeof alone, effects.length],
		["function", 2],
		"each wrong step should be accepted while #285 is open",
	);
});

Deno.test("known bug (#285): an annotation on the function's result rejects the wrong one", () => {
	// Given: a function with both steps that says what it returns
	const annotated = <I, T, U, E>(
		effect: Effect<I, T, E>,
		next: () => Effect<I, T, E>,
		other: () => Effect<I, U, E>,
	): Effect<I, T, E>[] => {
		const kept = effect.orElse((held) => Failure(held));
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
