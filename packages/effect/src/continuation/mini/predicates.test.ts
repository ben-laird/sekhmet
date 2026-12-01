/**
 * How the `Continuation` predicates tell its kinds apart: each holds for its
 * own kind only, narrows the variant, and its `…And` form tests the payload too.
 */

import { union } from "@sekhmet/enum/core/mini";
import { Ok } from "@sekhmet/enum/result/mini";
import { assert, assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import {
	Async,
	type AsyncContinuation,
	Chained,
	type ChainedSteps,
	type Continuation,
	Deferred,
	type DeferredContinuation,
	Ready,
} from "./core.ts";
import {
	isAsync,
	isAsyncAnd,
	isChained,
	isChainedAnd,
	isDeferred,
	isDeferredAnd,
	isReady,
	isReadyAnd,
} from "./predicates.ts";

Deno.test("each predicate holds for its own kind only", () => {
	/** The computation's value. */
	const VALUE: number = 42;

	/** Starts async work that never resolves, with no cleanup. */
	const START: AsyncContinuation<number> = () => undefined;

	/** Takes the next step, to a ready value. */
	const NEXT: DeferredContinuation<number> = () => Ready(1);

	/** Two steps to run in order. */
	const STEPS: ChainedSteps<number, never, number> = {
		firstStep: () => Ready(Ok(1)),
		nextStep: () => Ready(2),
	};

	// Given: one continuation of each kind
	const values: Continuation<number>[] = [
		Ready(VALUE),
		Async(START),
		Deferred(NEXT),
		Chained(STEPS),
	];

	// When: every predicate tests every value
	const table = values.map((value) => {
		return [
			isReady(value),
			isAsync(value),
			isDeferred(value),
			isChained(value),
		];
	});

	// Then: each predicate holds for its own kind only
	assertEquals(
		table,
		[
			[true, false, false, false],
			[false, true, false, false],
			[false, false, true, false],
			[false, false, false, true],
		],
		"each predicate should hold for its own kind only",
	);
});

Deno.test("isReady narrows, so the value reads directly", () => {
	/** The computation's value. */
	const VALUE: number = 42;

	// Given: a continuation typed as any kind
	const subject: Continuation<number> = Ready(VALUE);

	// When: isReady narrows it
	assert(isReady(subject), "Ready(VALUE) should be Ready");

	// Then: its payload reads directly
	const value: number = union(subject);

	assertEquals(value, VALUE, "the narrowed value should read the value");
});

Deno.test("isReadyAnd tests the value of a Ready only", () => {
	/** The computation's value. */
	const VALUE: number = 42;

	/** Starts async work that never resolves, with no cleanup. */
	const START: AsyncContinuation<number> = () => undefined;

	// Given: a Ready continuation and another kind
	const held: Continuation<number> = Ready(VALUE);
	const other: Continuation<number> = Async(START);

	// When: it is tested with predicates that hold and fail
	const results = [
		isReadyAnd(held, (value) => value === VALUE),
		isReadyAnd(held, () => false),
		isReadyAnd(other, () => true),
	];

	// Then: it holds only for the right kind with a predicate that holds
	assertEquals(
		results,
		[true, false, false],
		"isReadyAnd should hold only for a Ready continuation whose predicate holds",
	);
});

Deno.test("isAsyncAnd tests the function that starts the async work of a Async only", () => {
	/** Starts async work that never resolves, with no cleanup. */
	const START: AsyncContinuation<number> = () => undefined;

	/** Takes the next step, to a ready value. */
	const NEXT: DeferredContinuation<number> = () => Ready(1);

	// Given: a Async continuation and another kind
	const held: Continuation<number> = Async(START);
	const other: Continuation<number> = Deferred(NEXT);

	// When: it is tested with predicates that hold and fail
	const results = [
		isAsyncAnd(held, (fn) => fn === START),
		isAsyncAnd(held, () => false),
		isAsyncAnd(other, () => true),
	];

	// Then: it holds only for the right kind with a predicate that holds
	assertEquals(
		results,
		[true, false, false],
		"isAsyncAnd should hold only for a Async continuation whose predicate holds",
	);
});

Deno.test("isDeferredAnd tests the function that takes the next step of a Deferred only", () => {
	/** Takes the next step, to a ready value. */
	const NEXT: DeferredContinuation<number> = () => Ready(1);

	/** The computation's value. */
	const VALUE: number = 42;

	// Given: a Deferred continuation and another kind
	const held: Continuation<number> = Deferred(NEXT);
	const other: Continuation<number> = Ready(VALUE);

	// When: it is tested with predicates that hold and fail
	const results = [
		isDeferredAnd(held, (fn) => fn === NEXT),
		isDeferredAnd(held, () => false),
		isDeferredAnd(other, () => true),
	];

	// Then: it holds only for the right kind with a predicate that holds
	assertEquals(
		results,
		[true, false, false],
		"isDeferredAnd should hold only for a Deferred continuation whose predicate holds",
	);
});

Deno.test("isChainedAnd tests the function that opens the steps of a Chained only", () => {
	/** Two steps to run in order. */
	const STEPS: ChainedSteps<number, never, number> = {
		firstStep: () => Ready(Ok(1)),
		nextStep: () => Ready(2),
	};

	/** The computation's value. */
	const VALUE: number = 42;

	// Given: a Chained continuation and another kind
	const held: Continuation<number> = Chained(STEPS);
	const other: Continuation<number> = Ready(VALUE);

	// When: it is tested with predicates that hold and fail
	const results = [
		isChainedAnd(held, (open) => open((opened) => Object.is(opened, STEPS))),
		isChainedAnd(held, () => false),
		isChainedAnd(other, () => true),
	];

	// Then: it holds only for the right kind with a predicate that holds
	assertEquals(
		results,
		[true, false, false],
		"isChainedAnd should hold only for a Chained continuation whose predicate holds",
	);
});

Deno.test("an …And test on a narrowed continuation keeps its false branch", () => {
	/** The computation's value. */
	const VALUE: number = 42;

	// Given: a continuation already narrowed to Ready
	const subject: Continuation<number> = Ready(VALUE);

	assert(isReady(subject), "Ready(VALUE) should be Ready");

	// When: a failing predicate is tested on it
	const held = isReadyAnd(subject, () => false);

	// Then: it doesn't hold, and the false branch still reads the payload
	assertEquals(held, false, "a predicate that fails should not hold");
	if (!isReadyAnd(subject, () => false)) {
		assertType<IsExact<typeof subject, never>>(false);

		assertEquals(
			union(subject),
			VALUE,
			"the false branch should still read the payload",
		);
	}
});
