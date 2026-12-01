/**
 * A known bug, not a promise: main `Effect`'s `and`, `andThen`, `or` and
 * `orElse` accept a step of the wrong type in un-annotated generic code, after
 * they accepted a right one (#285). When `deno check` rejects a step below, the
 * bug is fixed: delete this file, and the bug's passages in
 * `docs/decisions/enum.md` and the package's `docs/concepts.md`. The tests are of
 * types only: no effect is run.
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

/** A receiver that holds a `T`, and steps off it, two of which give a `U`. */
interface ValueSteps<I, T, U, E> {
	/** The receiver */
	readonly effect: Effect<I, T, E>;
	/** An error, whose `Failure` leaves the value open */
	readonly error: E;
	/** The step that fits */
	readonly next: Effect<I, T, E>;
	/** The step that doesn't */
	readonly other: Effect<I, U, E>;
	/** The step that fits, and reads the error */
	readonly nextBy: Effect<E, T, E>;
	/** The step that doesn't, and reads the error */
	readonly otherBy: Effect<E, U, E>;
}

/** A receiver that fails with an `E`, and steps off it, two of which give an `F`. */
interface ErrorSteps<I, T, E, F> {
	/** The receiver */
	readonly effect: Effect<I, T, E>;
	/** A value, whose `Success` leaves the error open */
	readonly value: T;
	/** The step that fits */
	readonly next: Effect<I, T, E>;
	/** The step that doesn't */
	readonly other: Effect<I, T, F>;
	/** The step that fits, and reads the value */
	readonly nextBy: Effect<T, T, E>;
	/** The step that doesn't, and reads the value */
	readonly otherBy: Effect<T, T, F>;
}

Deno.test("known bug (#285): a wrong value is accepted after a right one, and alone it isn't", () => {
	// Given: a step of another type parameter, with nothing else off its
	// receiver
	const alone = <I, T, U, E>({
		effect,
		error,
		other,
		otherBy,
	}: ValueSteps<I, T, U, E>): unknown => [
		// @ts-expect-error: U isn't T
		effect.or(Failure(error)).or(otherBy),
		// @ts-expect-error: U isn't T
		effect.orElse((held) => Failure(held)).orElse(() => other),
	];

	// Given: the same steps, each after one that fits
	const or = <I, T, U, E>({
		effect,
		error,
		nextBy,
		otherBy,
	}: ValueSteps<I, T, U, E>) => {
		const kept = effect.or(Failure(error));
		const first = kept.or(nextBy);
		const second = kept.or(otherBy);

		return { first, second };
	};
	const orElse = <I, T, U, E>({
		effect,
		next,
		other,
	}: ValueSteps<I, T, U, E>) => {
		const kept = effect.orElse((held) => Failure(held));
		const first = kept.orElse(() => next);
		const second = kept.orElse(() => other);

		return { first, second };
	};

	// When: the wrong ones are called with a number's receiver and a string
	const right = Success<number, NotFound>(1);
	const wrong = Success<string, NotFound>("text");
	const steps: ValueSteps<unknown, number, string, NotFound> = {
		effect: right,
		error: new NotFound(),
		next: right,
		other: wrong,
		nextBy: right,
		otherBy: wrong,
	};
	const effects = [or(steps).second, orElse(steps).second];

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
	const alone = <I, T, E, F>({
		effect,
		value,
		other,
		otherBy,
	}: ErrorSteps<I, T, E, F>): unknown => [
		// @ts-expect-error: F isn't E
		effect.and(Success(value)).and(otherBy),
		// @ts-expect-error: F isn't E
		effect.andThen((held) => Success(held)).andThen(() => other),
	];

	// Given: the same steps, each after one that fits
	const and = <I, T, E, F>({
		effect,
		value,
		nextBy,
		otherBy,
	}: ErrorSteps<I, T, E, F>) => {
		const kept = effect.and(Success(value));
		const first = kept.and(nextBy);
		const second = kept.and(otherBy);

		return { first, second };
	};
	const andThen = <I, T, E, F>({
		effect,
		next,
		other,
	}: ErrorSteps<I, T, E, F>) => {
		const kept = effect.andThen((held) => Success(held));
		const first = kept.andThen(() => next);
		const second = kept.andThen(() => other);

		return { first, second };
	};

	// When: the wrong ones are called with a NotFound's receiver and a Denied
	const right = Success<number, NotFound>(1);
	const wrong = Failure<number, Denied>(new Denied());
	const steps: ErrorSteps<unknown, number, NotFound, Denied> = {
		effect: right,
		value: 1,
		next: right,
		other: wrong,
		nextBy: right,
		otherBy: wrong,
	};
	const effects = [and(steps).second, andThen(steps).second];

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
	const annotated = <I, T, U, E>({
		effect,
		next,
		other,
	}: ValueSteps<I, T, U, E>): Effect<I, T, E>[] => {
		const kept = effect.orElse((held) => Failure(held));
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
