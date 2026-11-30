/**
 * How the `FiberState` accessors read what one kind holds: each is `Some`
 * for its own kind and `None` for the others.
 */

import { isNone, unwrap } from "@sekhmet/enum/option/mini";
import { Ok } from "@sekhmet/enum/result/mini";
import { assert, assertEquals } from "@std/assert";
import { Ready } from "@/src/continuation/mini/core.ts";
import { Success } from "@/src/effect/mini/effect.ts";
import type { FiberResult } from "@/src/fiber-error/mini/core.ts";
import { complete, queued, running, suspended } from "./accessors.ts";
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

Deno.test("queued is Some for Queued only", () => {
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

	// When: each is read for the queued fiber's record
	const some = queued(held);
	const none = queued(other);

	// Then: only the Queued value has it
	assertEquals(
		unwrap(some),
		QUEUED_STATE,
		"a Queued fiber state should give the queued fiber's record",
	);

	assert(isNone(none), "a Running fiber state should give None");
});

Deno.test("running is Some for Running only", () => {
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

	// When: each is read for the running fiber's record
	const some = running(held);
	const none = running(other);

	// Then: only the Running value has it
	assertEquals(
		unwrap(some),
		RUNNING_STATE,
		"a Running fiber state should give the running fiber's record",
	);

	assert(isNone(none), "a Suspended fiber state should give None");
});

Deno.test("suspended is Some for Suspended only", () => {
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

	// When: each is read for the suspended fiber's record
	const some = suspended(held);
	const none = suspended(other);

	// Then: only the Suspended value has it
	assertEquals(
		unwrap(some),
		SUSPENDED_STATE,
		"a Suspended fiber state should give the suspended fiber's record",
	);

	assert(isNone(none), "a Complete fiber state should give None");
});

Deno.test("complete is Some for Complete only", () => {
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

	// When: each is read for the fiber's result
	const some = complete(held);
	const none = complete(other);

	// Then: only the Complete value has it
	assertEquals(
		unwrap(some),
		RESULT,
		"a Complete fiber state should give the fiber's result",
	);

	assert(isNone(none), "a Queued fiber state should give None");
});
