/**
 * How the `FiberState` predicates tell its kinds apart: each holds for its
 * own kind only, narrows the variant, and its `…And` form tests the payload too.
 */

import { union } from "@sekhmet/enum/core/mini";
import { Ok } from "@sekhmet/enum/result/mini";
import { assert, assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Ready } from "@/src/continuation/mini/core.ts";
import { Success } from "@/src/effect/mini/effect.ts";
import type { FiberResult } from "@/src/fiber-error/mini/core.ts";
import {
	Complete,
	type FiberState,
	Queued,
	type QueuedFiberState,
	Running,
	type RunningFiberState,
	Suspended,
	type SuspendedFiberState,
} from "./core.ts";
import {
	isComplete,
	isCompleteAnd,
	isQueued,
	isQueuedAnd,
	isRunning,
	isRunningAnd,
	isSuspended,
	isSuspendedAnd,
} from "./predicates.ts";

Deno.test("each predicate holds for its own kind only", () => {
	/** A queued fiber's record: the effect it will run, and no joiners. */
	const QUEUED_STATE: QueuedFiberState<void, number, string> = {
		effect: Success(1),
		finalizers: [],
	};

	/** A running fiber's record: its current step, and no joiners. */
	const RUNNING_STATE: RunningFiberState<number, string> = {
		currentOutput: Ready(Ok(1)),
		finalizers: [],
	};

	/** A suspended fiber's record: no cleanup, and no joiners. */
	const SUSPENDED_STATE: SuspendedFiberState<number, string> = {
		cancellation: undefined,
		finalizers: [],
	};

	/** A completed fiber's result. */
	const RESULT: FiberResult<number, string> = Ok(1);

	// Given: one fiber state of each kind
	const values: FiberState<void, number, string>[] = [
		Queued(QUEUED_STATE),
		Running(RUNNING_STATE),
		Suspended(SUSPENDED_STATE),
		Complete(RESULT),
	];

	// When: every predicate tests every value
	const table = values.map((value) => {
		return [
			isQueued(value),
			isRunning(value),
			isSuspended(value),
			isComplete(value),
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

Deno.test("isQueued narrows, so the queued fiber's record reads directly", () => {
	/** A queued fiber's record: the effect it will run, and no joiners. */
	const QUEUED_STATE: QueuedFiberState<void, number, string> = {
		effect: Success(1),
		finalizers: [],
	};

	// Given: a fiber state typed as any kind
	const subject: FiberState<void, number, string> = Queued(QUEUED_STATE);

	// When: isQueued narrows it
	assert(isQueued(subject), "Queued(QUEUED_STATE) should be Queued");

	// Then: its payload reads directly
	const state: QueuedFiberState<void, number, string> = union(subject);

	assertEquals(
		state,
		QUEUED_STATE,
		"the narrowed value should read the queued fiber's record",
	);
});

Deno.test("isQueuedAnd tests the queued fiber's record of a Queued only", () => {
	/** A queued fiber's record: the effect it will run, and no joiners. */
	const QUEUED_STATE: QueuedFiberState<void, number, string> = {
		effect: Success(1),
		finalizers: [],
	};

	/** A running fiber's record: its current step, and no joiners. */
	const RUNNING_STATE: RunningFiberState<number, string> = {
		currentOutput: Ready(Ok(1)),
		finalizers: [],
	};

	// Given: a Queued fiber state and another kind
	const held: FiberState<void, number, string> = Queued(QUEUED_STATE);
	const other: FiberState<void, number, string> = Running(RUNNING_STATE);

	// When: it is tested with predicates that hold and fail
	const results = [
		isQueuedAnd(held, (state) => state === QUEUED_STATE),
		isQueuedAnd(held, () => false),
		isQueuedAnd(other, () => true),
	];

	// Then: it holds only for the right kind with a predicate that holds
	assertEquals(
		results,
		[true, false, false],
		"isQueuedAnd should hold only for a Queued fiber state whose predicate holds",
	);
});

Deno.test("isRunningAnd tests the running fiber's record of a Running only", () => {
	/** A running fiber's record: its current step, and no joiners. */
	const RUNNING_STATE: RunningFiberState<number, string> = {
		currentOutput: Ready(Ok(1)),
		finalizers: [],
	};

	/** A suspended fiber's record: no cleanup, and no joiners. */
	const SUSPENDED_STATE: SuspendedFiberState<number, string> = {
		cancellation: undefined,
		finalizers: [],
	};

	// Given: a Running fiber state and another kind
	const held: FiberState<void, number, string> = Running(RUNNING_STATE);
	const other: FiberState<void, number, string> = Suspended(SUSPENDED_STATE);

	// When: it is tested with predicates that hold and fail
	const results = [
		isRunningAnd(held, (state) => state === RUNNING_STATE),
		isRunningAnd(held, () => false),
		isRunningAnd(other, () => true),
	];

	// Then: it holds only for the right kind with a predicate that holds
	assertEquals(
		results,
		[true, false, false],
		"isRunningAnd should hold only for a Running fiber state whose predicate holds",
	);
});

Deno.test("isSuspendedAnd tests the suspended fiber's record of a Suspended only", () => {
	/** A suspended fiber's record: no cleanup, and no joiners. */
	const SUSPENDED_STATE: SuspendedFiberState<number, string> = {
		cancellation: undefined,
		finalizers: [],
	};

	/** A completed fiber's result. */
	const RESULT: FiberResult<number, string> = Ok(1);

	// Given: a Suspended fiber state and another kind
	const held: FiberState<void, number, string> = Suspended(SUSPENDED_STATE);
	const other: FiberState<void, number, string> = Complete(RESULT);

	// When: it is tested with predicates that hold and fail
	const results = [
		isSuspendedAnd(held, (state) => state === SUSPENDED_STATE),
		isSuspendedAnd(held, () => false),
		isSuspendedAnd(other, () => true),
	];

	// Then: it holds only for the right kind with a predicate that holds
	assertEquals(
		results,
		[true, false, false],
		"isSuspendedAnd should hold only for a Suspended fiber state whose predicate holds",
	);
});

Deno.test("isCompleteAnd tests the fiber's result of a Complete only", () => {
	/** A completed fiber's result. */
	const RESULT: FiberResult<number, string> = Ok(1);

	/** A queued fiber's record: the effect it will run, and no joiners. */
	const QUEUED_STATE: QueuedFiberState<void, number, string> = {
		effect: Success(1),
		finalizers: [],
	};

	// Given: a Complete fiber state and another kind
	const held: FiberState<void, number, string> = Complete(RESULT);
	const other: FiberState<void, number, string> = Queued(QUEUED_STATE);

	// When: it is tested with predicates that hold and fail
	const results = [
		isCompleteAnd(held, (result) => result === RESULT),
		isCompleteAnd(held, () => false),
		isCompleteAnd(other, () => true),
	];

	// Then: it holds only for the right kind with a predicate that holds
	assertEquals(
		results,
		[true, false, false],
		"isCompleteAnd should hold only for a Complete fiber state whose predicate holds",
	);
});

Deno.test("an …And test on a narrowed fiber state keeps its false branch", () => {
	/** A queued fiber's record: the effect it will run, and no joiners. */
	const QUEUED_STATE: QueuedFiberState<void, number, string> = {
		effect: Success(1),
		finalizers: [],
	};

	// Given: a fiber state already narrowed to Queued
	const subject: FiberState<void, number, string> = Queued(QUEUED_STATE);

	assert(isQueued(subject), "Queued(QUEUED_STATE) should be Queued");

	// When: a failing predicate is tested on it
	const held = isQueuedAnd(subject, () => false);

	// Then: it doesn't hold, and the false branch still reads the payload
	assertEquals(held, false, "a predicate that fails should not hold");
	if (!isQueuedAnd(subject, () => false)) {
		assertType<IsExact<typeof subject, never>>(false);

		assertEquals(
			union(subject),
			QUEUED_STATE,
			"the false branch should still read the payload",
		);
	}
});
