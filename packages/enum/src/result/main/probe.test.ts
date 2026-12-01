/**
 * In code generic over a `Result`'s types, its receiver's type is the result's,
 * so a wrong step is rejected whatever came before it (#285).
 */

import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Err, Ok, type Result } from "./mod.ts";

Deno.test("a wrong step is rejected after a right one", () => {
	// Given: un-annotated chains, each with a step that fits and one that doesn't
	const values = <T, U, E>(
		result: Result<T, E>,
		next: Result<T, E>,
		other: Result<U, E>,
	): unknown => {
		const kept = result.orElse((error) => Err(error));

		return [
			kept.or(next),
			kept.orElse(() => next),
			// @ts-expect-error: U isn't T
			kept.or(other),
			// @ts-expect-error: U isn't T
			kept.orElse(() => other),
		];
	};
	const errors = <T, E, F>(
		result: Result<T, E>,
		next: Result<T, E>,
		other: Result<T, F>,
	): unknown => {
		const kept = result.andThen((value) => Ok(value));

		return [
			kept.and(next),
			kept.andThen(() => next),
			// @ts-expect-error: F isn't E
			kept.and(other),
			// @ts-expect-error: F isn't E
			kept.andThen(() => other),
		];
	};

	// When: they are only written
	const kinds = [typeof values, typeof errors];

	// Then: each wrong step didn't fit
	assertEquals(kinds, ["function", "function"], "they should only be written");
});

Deno.test("a generic chain's type is its receiver's", () => {
	// Given: steps that leave the error open, and one that names it
	const chain = <T, E>(
		result: Result<T, E>,
		step: (value: T) => Result<T, E>,
	) => {
		const open = result.andThen((value) => Ok(value));
		const declared = open.andThen(step).andThen((value) => Ok(value));

		assertType<IsExact<typeof open, Result<T, E>>>(true);
		assertType<IsExact<typeof declared, Result<T, E>>>(true);

		return declared;
	};

	// When: it is called
	const chained = chain(Ok<number, string>(1), (value) => Ok(value + 1));

	// Then: it is the concrete type
	assertType<IsExact<typeof chained, Result<number, string>>>(true);

	assertEquals(chained.unwrap(), 2, "the step should have run");
});

Deno.test("a method bound to its receiver can be called", () => {
	// Given: a joint method, bound
	const result: Result<number, string> = Ok(1);
	const bound = result.andThen.bind(result);

	// When: it is called without its receiver
	const next = bound((value) => Ok(value + 1));

	// Then: it ran, with the types bind erases
	assertType<IsExact<typeof next, Result<unknown, unknown>>>(true);

	assertEquals(next.unwrap(), 2, "the step should have run");
});
