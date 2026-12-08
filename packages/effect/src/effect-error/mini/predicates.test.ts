/**
 * How the `EffectError` predicates tell its kinds apart: each holds for its
 * own kind only, narrows the variant, and its `…And` form tests the payload too.
 */

import { union } from "@sekhmet/enum/core/mini";
import { assert, assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { type EffectError, ExceptionOccurred, Failed } from "./core.ts";
import {
	isExceptionOccurred,
	isExceptionOccurredAnd,
	isFailed,
	isFailedAnd,
} from "./predicates.ts";

Deno.test("each predicate holds for its own kind only", () => {
	/** The effect's typed error. */
	const ERROR: string = "not found";

	/** What a callback threw. */
	const EXCEPTION: unknown = new Error("boom");

	// Given: one effect error of each kind
	const values: EffectError<string>[] = [
		Failed(ERROR),
		ExceptionOccurred(EXCEPTION),
	];

	// When: every predicate tests every value
	const table = values.map((value) => {
		return [isFailed(value), isExceptionOccurred(value)];
	});

	// Then: each predicate holds for its own kind only
	assertEquals(
		table,
		[
			[true, false],
			[false, true],
		],
		"each predicate should hold for its own kind only",
	);
});

Deno.test("isFailed narrows, so the typed error reads directly", () => {
	/** The effect's typed error. */
	const ERROR: string = "not found";

	// Given: an effect error typed as any kind
	const subject: EffectError<string> = Failed(ERROR);

	// When: isFailed narrows it
	assert(isFailed(subject), "Failed(ERROR) should be Failed");

	// Then: its payload reads directly
	const error: string = union(subject);

	assertEquals(error, ERROR, "the narrowed value should read the typed error");
});

Deno.test("isFailedAnd tests the typed error of a Failed only", () => {
	/** The effect's typed error. */
	const ERROR: string = "not found";

	/** What a callback threw. */
	const EXCEPTION: unknown = new Error("boom");

	// Given: a Failed effect error and another kind
	const held: EffectError<string> = Failed(ERROR);
	const other: EffectError<string> = ExceptionOccurred(EXCEPTION);

	// When: it is tested with predicates that hold and fail
	const results = [
		isFailedAnd(held, (error) => error === ERROR),
		isFailedAnd(held, () => false),
		isFailedAnd(other, () => true),
	];

	// Then: it holds only for the right kind with a predicate that holds
	assertEquals(
		results,
		[true, false, false],
		"isFailedAnd should hold only for a Failed effect error whose predicate holds",
	);
});

Deno.test("isExceptionOccurredAnd tests the thrown exception of a ExceptionOccurred only", () => {
	/** What a callback threw. */
	const EXCEPTION: unknown = new Error("boom");

	/** The effect's typed error. */
	const ERROR: string = "not found";

	// Given: a ExceptionOccurred effect error and another kind
	const held: EffectError<string> = ExceptionOccurred(EXCEPTION);
	const other: EffectError<string> = Failed(ERROR);

	// When: it is tested with predicates that hold and fail
	const results = [
		isExceptionOccurredAnd(held, (exception) => exception === EXCEPTION),
		isExceptionOccurredAnd(held, () => false),
		isExceptionOccurredAnd(other, () => true),
	];

	// Then: it holds only for the right kind with a predicate that holds
	assertEquals(
		results,
		[true, false, false],
		"isExceptionOccurredAnd should hold only for a ExceptionOccurred effect error whose predicate holds",
	);
});

Deno.test("an …And test on a narrowed effect error keeps its false branch", () => {
	/** The effect's typed error. */
	const ERROR: string = "not found";

	// Given: an effect error already narrowed to Failed
	const subject: EffectError<string> = Failed(ERROR);

	assert(isFailed(subject), "Failed(ERROR) should be Failed");

	// When: a failing predicate is tested on it
	const held = isFailedAnd(subject, () => false);

	// Then: it doesn't hold, and the false branch still reads the payload
	assertEquals(held, false, "a predicate that fails should not hold");
	if (!isFailedAnd(subject, () => false)) {
		assertType<IsExact<typeof subject, never>>(false);

		assertEquals(
			union(subject),
			ERROR,
			"the false branch should still read the payload",
		);
	}
});
