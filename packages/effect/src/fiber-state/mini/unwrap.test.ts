/**
 * How the `FiberState` unwraps read one kind's payload: they give it for
 * their own kind, and for another kind panic (`expect…`, `unwrap…`) or fall
 * back (`unwrap…Or`, `unwrap…OrElse`).
 */

import { Ok } from "@sekhmet/enum/result/mini";
import { code, readIssue, value } from "@sekhmet/issue/issue/mini";
import { Panic } from "@sekhmet/panic/mini/core";
import { assert, assertEquals, assertThrows } from "@std/assert";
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
	expectComplete,
	expectQueued,
	expectRunning,
	expectSuspended,
	unwrapComplete,
	unwrapCompleteOr,
	unwrapCompleteOrElse,
	unwrapQueued,
	unwrapQueuedOr,
	unwrapQueuedOrElse,
	unwrapRunning,
	unwrapRunningOr,
	unwrapRunningOrElse,
	unwrapSuspended,
	unwrapSuspendedOr,
	unwrapSuspendedOrElse,
} from "./unwrap.ts";

Deno.test("the Queued unwraps return the queued fiber's record, or panic or fall back otherwise", async (t) => {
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

	/** What a fallback gives instead. */
	const FALLBACK: QueuedFiberState<void, number, string> = {
		effect: Success(2),
		finalizers: [],
	};

	// Given: a Queued fiber state and another kind
	const held: FiberState<void, number, string> = Queued(QUEUED_STATE);
	const other: FiberState<void, number, string> = Running(RUNNING_STATE);

	// When: each is unwrapped

	// Then: the Queued value gives the queued fiber's record; the other panics or falls back
	await t.step("expectQueued and unwrapQueued", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be Queued";

		assertEquals(
			expectQueued(held, EXPECTATION),
			QUEUED_STATE,
			"expectQueued should give the queued fiber's record",
		);

		assertEquals(
			unwrapQueued(held),
			QUEUED_STATE,
			"unwrapQueued should give the queued fiber's record",
		);

		assertThrows(
			() => expectQueued(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectQueued on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapQueued(other),
			Panic,
			"FiberState unwrapQueued failed!",
			"unwrapQueued on another kind should panic",
		);
	});
	await t.step("unwrapQueuedOr and unwrapQueuedOrElse", () => {
		assertEquals(
			unwrapQueuedOr(held, FALLBACK),
			QUEUED_STATE,
			"unwrapQueuedOr should give the queued fiber's record",
		);

		assertEquals(
			unwrapQueuedOr(other, FALLBACK),
			FALLBACK,
			"unwrapQueuedOr should fall back on another kind",
		);

		assertEquals(
			unwrapQueuedOrElse(held, () => FALLBACK),
			QUEUED_STATE,
			"unwrapQueuedOrElse should give the queued fiber's record",
		);

		assertEquals(
			unwrapQueuedOrElse(other, (value) =>
				value === other ? FALLBACK : QUEUED_STATE,
			),
			FALLBACK,
			"unwrapQueuedOrElse should compute the fallback from the value",
		);
	});
});

Deno.test("the Running unwraps return the running fiber's record, or panic or fall back otherwise", async (t) => {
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

	/** What a fallback gives instead. */
	const FALLBACK: RunningFiberState<number, string> = {
		currentOutput: Ready(Ok(2)),
		finalizers: [],
	};

	// Given: a Running fiber state and another kind
	const held: FiberState<void, number, string> = Running(RUNNING_STATE);
	const other: FiberState<void, number, string> = Suspended(SUSPENDED_STATE);

	// When: each is unwrapped

	// Then: the Running value gives the running fiber's record; the other panics or falls back
	await t.step("expectRunning and unwrapRunning", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be Running";

		assertEquals(
			expectRunning(held, EXPECTATION),
			RUNNING_STATE,
			"expectRunning should give the running fiber's record",
		);

		assertEquals(
			unwrapRunning(held),
			RUNNING_STATE,
			"unwrapRunning should give the running fiber's record",
		);

		assertThrows(
			() => expectRunning(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectRunning on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapRunning(other),
			Panic,
			"FiberState unwrapRunning failed!",
			"unwrapRunning on another kind should panic",
		);
	});
	await t.step("unwrapRunningOr and unwrapRunningOrElse", () => {
		assertEquals(
			unwrapRunningOr(held, FALLBACK),
			RUNNING_STATE,
			"unwrapRunningOr should give the running fiber's record",
		);

		assertEquals(
			unwrapRunningOr(other, FALLBACK),
			FALLBACK,
			"unwrapRunningOr should fall back on another kind",
		);

		assertEquals(
			unwrapRunningOrElse(held, () => FALLBACK),
			RUNNING_STATE,
			"unwrapRunningOrElse should give the running fiber's record",
		);

		assertEquals(
			unwrapRunningOrElse(other, (value) =>
				value === other ? FALLBACK : RUNNING_STATE,
			),
			FALLBACK,
			"unwrapRunningOrElse should compute the fallback from the value",
		);
	});
});

Deno.test("the Suspended unwraps return the suspended fiber's record, or panic or fall back otherwise", async (t) => {
	/** A suspended fiber's record: no cleanup, and no joiners. */
	const SUSPENDED_STATE: SuspendedFiberState<number, string> = {
		cancellation: undefined,
		finalizers: [],
	};

	/** A completed fiber's result. */
	const RESULT: FiberResult<number, string> = Ok(1);

	/** What a fallback gives instead. */
	const FALLBACK: SuspendedFiberState<number, string> = {
		cancellation: () => {},
		finalizers: [],
	};

	// Given: a Suspended fiber state and another kind
	const held: FiberState<void, number, string> = Suspended(SUSPENDED_STATE);
	const other: FiberState<void, number, string> = Complete(RESULT);

	// When: each is unwrapped

	// Then: the Suspended value gives the suspended fiber's record; the other panics or falls back
	await t.step("expectSuspended and unwrapSuspended", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be Suspended";

		assertEquals(
			expectSuspended(held, EXPECTATION),
			SUSPENDED_STATE,
			"expectSuspended should give the suspended fiber's record",
		);

		assertEquals(
			unwrapSuspended(held),
			SUSPENDED_STATE,
			"unwrapSuspended should give the suspended fiber's record",
		);

		assertThrows(
			() => expectSuspended(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectSuspended on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapSuspended(other),
			Panic,
			"FiberState unwrapSuspended failed!",
			"unwrapSuspended on another kind should panic",
		);
	});
	await t.step("unwrapSuspendedOr and unwrapSuspendedOrElse", () => {
		assertEquals(
			unwrapSuspendedOr(held, FALLBACK),
			SUSPENDED_STATE,
			"unwrapSuspendedOr should give the suspended fiber's record",
		);

		assertEquals(
			unwrapSuspendedOr(other, FALLBACK),
			FALLBACK,
			"unwrapSuspendedOr should fall back on another kind",
		);

		assertEquals(
			unwrapSuspendedOrElse(held, () => FALLBACK),
			SUSPENDED_STATE,
			"unwrapSuspendedOrElse should give the suspended fiber's record",
		);

		assertEquals(
			unwrapSuspendedOrElse(other, (value) =>
				value === other ? FALLBACK : SUSPENDED_STATE,
			),
			FALLBACK,
			"unwrapSuspendedOrElse should compute the fallback from the value",
		);
	});
});

Deno.test("the Complete unwraps return the fiber's result, or panic or fall back otherwise", async (t) => {
	/** A completed fiber's result. */
	const RESULT: FiberResult<number, string> = Ok(1);

	/** A queued fiber's record: the effect it will run, and no joiners. */
	const QUEUED_STATE: QueuedFiberState<void, number, string> = {
		effect: Success(1),
		finalizers: [],
	};

	/** What a fallback gives instead. */
	const FALLBACK: FiberResult<number, string> = Ok(2);

	// Given: a Complete fiber state and another kind
	const held: FiberState<void, number, string> = Complete(RESULT);
	const other: FiberState<void, number, string> = Queued(QUEUED_STATE);

	// When: each is unwrapped

	// Then: the Complete value gives the fiber's result; the other panics or falls back
	await t.step("expectComplete and unwrapComplete", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be Complete";

		assertEquals(
			expectComplete(held, EXPECTATION),
			RESULT,
			"expectComplete should give the fiber's result",
		);

		assertEquals(
			unwrapComplete(held),
			RESULT,
			"unwrapComplete should give the fiber's result",
		);

		assertThrows(
			() => expectComplete(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectComplete on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapComplete(other),
			Panic,
			"FiberState unwrapComplete failed!",
			"unwrapComplete on another kind should panic",
		);
	});
	await t.step("unwrapCompleteOr and unwrapCompleteOrElse", () => {
		assertEquals(
			unwrapCompleteOr(held, FALLBACK),
			RESULT,
			"unwrapCompleteOr should give the fiber's result",
		);

		assertEquals(
			unwrapCompleteOr(other, FALLBACK),
			FALLBACK,
			"unwrapCompleteOr should fall back on another kind",
		);

		assertEquals(
			unwrapCompleteOrElse(held, () => FALLBACK),
			RESULT,
			"unwrapCompleteOrElse should give the fiber's result",
		);

		assertEquals(
			unwrapCompleteOrElse(other, (value) =>
				value === other ? FALLBACK : RESULT,
			),
			FALLBACK,
			"unwrapCompleteOrElse should compute the fallback from the value",
		);
	});
});

Deno.test("a failed unwrap panics with enum's UnexpectedVariant issue, holding the fiber state and its payload", () => {
	// Given: a Running fiber state, which is not Queued
	/** A running fiber's record: its current step, and no joiners. */
	const RUNNING_STATE: RunningFiberState<number, string> = {
		currentOutput: Ready(Ok(1)),
		finalizers: [],
	};

	/** The caller's expectation, which the panic should carry. */
	const EXPECTATION = "must be Queued";

	const other: FiberState<void, number, string> = Running(RUNNING_STATE);

	// When: it is expected to be Queued
	const thrown = assertThrows(
		() => expectQueued(other, EXPECTATION),
		Panic,
		EXPECTATION,
		"expectQueued on another kind should panic with the expectation",
	);

	// Then: the cause is an issue saying Queued was expected, holding the value and its payload
	const cause = readIssue(thrown.cause);

	assert(cause !== undefined, "the panic's cause should be an issue");

	assertEquals(
		code(cause),
		"enum/UnexpectedVariant",
		"the issue's code should say the variant was unexpected",
	);

	assertEquals(
		value(cause),
		{ expected: ["Queued"], actual: other, cause: RUNNING_STATE },
		"the issue should hold the kind expected, the fiber state, and its payload as the cause",
	);
});
