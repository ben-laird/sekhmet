/**
 * How the `FiberError` predicates tell its kinds apart: each holds for its
 * own kind only, narrows the variant, and its `…And` form tests the payload too.
 */

import { union } from "@sekhmet/enum/core/mini";
import { assert, assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Cancelled, Failed, type FiberError, Panicked } from "./core.ts";
import {
	isCancelled,
	isFailed,
	isFailedAnd,
	isPanicked,
	isPanickedAnd,
} from "./predicates.ts";

Deno.test("each predicate holds for its own kind only", () => {
	/** The effect's typed error. */
	const ERROR: string = "not found";

	/** What the effect threw. */
	const EXCEPTION: unknown = new Error("boom");

	// Given: one fiber error of each kind
	const values: FiberError<string>[] = [
		Failed(ERROR),
		Cancelled(),
		Panicked(EXCEPTION),
	];

	// When: every predicate tests every value
	const table = values.map((value) => {
		return [isFailed(value), isCancelled(value), isPanicked(value)];
	});

	// Then: each predicate holds for its own kind only
	assertEquals(
		table,
		[
			[true, false, false],
			[false, true, false],
			[false, false, true],
		],
		"each predicate should hold for its own kind only",
	);
});

Deno.test("isFailed narrows, so the typed error reads directly", () => {
	/** The effect's typed error. */
	const ERROR: string = "not found";

	// Given: a fiber error typed as any kind
	const subject: FiberError<string> = Failed(ERROR);

	// When: isFailed narrows it
	assert(isFailed(subject), "Failed(ERROR) should be Failed");

	// Then: its payload reads directly
	const error: string = union(subject);

	assertEquals(error, ERROR, "the narrowed value should read the typed error");
});

Deno.test("isFailedAnd tests the typed error of a Failed only", () => {
	/** The effect's typed error. */
	const ERROR: string = "not found";

	// Given: a Failed fiber error and another kind
	const held: FiberError<string> = Failed(ERROR);
	const other: FiberError<string> = Cancelled();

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
		"isFailedAnd should hold only for a Failed fiber error whose predicate holds",
	);
});

Deno.test("isPanickedAnd tests the thrown exception of a Panicked only", () => {
	/** What the effect threw. */
	const EXCEPTION: unknown = new Error("boom");

	/** The effect's typed error. */
	const ERROR: string = "not found";

	// Given: a Panicked fiber error and another kind
	const held: FiberError<string> = Panicked(EXCEPTION);
	const other: FiberError<string> = Failed(ERROR);

	// When: it is tested with predicates that hold and fail
	const results = [
		isPanickedAnd(held, (exception) => exception === EXCEPTION),
		isPanickedAnd(held, () => false),
		isPanickedAnd(other, () => true),
	];

	// Then: it holds only for the right kind with a predicate that holds
	assertEquals(
		results,
		[true, false, false],
		"isPanickedAnd should hold only for a Panicked fiber error whose predicate holds",
	);
});

Deno.test("an …And test on a narrowed fiber error keeps its false branch", () => {
	/** The effect's typed error. */
	const ERROR: string = "not found";

	// Given: a fiber error already narrowed to Failed
	const subject: FiberError<string> = Failed(ERROR);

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
