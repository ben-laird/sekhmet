/**
 * How the `Continuation` unwraps read one kind's payload: they give it for
 * their own kind, and for another kind panic (`expect…`, `unwrap…`) or fall
 * back (`unwrap…Or`, `unwrap…OrElse`).
 */

import { Ok } from "@sekhmet/enum/result/mini";
import { code, readIssue, value } from "@sekhmet/issue/issue/mini";
import { Panic } from "@sekhmet/panic/mini/core";
import { assert, assertEquals, assertThrows } from "@std/assert";
import {
	Async,
	type AsyncContinuation,
	Chained,
	type ChainedContinuation,
	type ChainedSteps,
	type Continuation,
	Deferred,
	type DeferredContinuation,
	Ready,
} from "./core.ts";
import {
	expectAsync,
	expectChained,
	expectDeferred,
	expectReady,
	unwrapAsync,
	unwrapAsyncOr,
	unwrapAsyncOrElse,
	unwrapChained,
	unwrapChainedOr,
	unwrapChainedOrElse,
	unwrapDeferred,
	unwrapDeferredOr,
	unwrapDeferredOrElse,
	unwrapReady,
	unwrapReadyOr,
	unwrapReadyOrElse,
} from "./unwrap.ts";

/** Whether `open` opens to the very steps given. */
function opensTo<S, F, T>({
	open,
	steps,
}: {
	open: ChainedContinuation<T>;
	steps: ChainedSteps<S, F, T>;
}): boolean {
	return open((opened) => Object.is(opened, steps));
}

Deno.test("the Ready unwraps return the value, or panic or fall back otherwise", async (t) => {
	/** The computation's value. */
	const VALUE: number = 42;

	/** Starts async work that never resolves, with no cleanup. */
	const START: AsyncContinuation<number> = () => undefined;

	/** What a fallback gives instead. */
	const FALLBACK: number = 0;

	// Given: a Ready continuation and another kind
	const held: Continuation<number> = Ready(VALUE);
	const other: Continuation<number> = Async(START);

	// When: each is unwrapped

	// Then: the Ready value gives the value; the other panics or falls back
	await t.step("expectReady and unwrapReady", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be Ready";

		assertEquals(
			expectReady(held, EXPECTATION),
			VALUE,
			"expectReady should give the value",
		);

		assertEquals(unwrapReady(held), VALUE, "unwrapReady should give the value");

		assertThrows(
			() => expectReady(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectReady on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapReady(other),
			Panic,
			"Continuation unwrapReady failed!",
			"unwrapReady on another kind should panic",
		);
	});
	await t.step("unwrapReadyOr and unwrapReadyOrElse", () => {
		assertEquals(
			unwrapReadyOr(held, FALLBACK),
			VALUE,
			"unwrapReadyOr should give the value",
		);

		assertEquals(
			unwrapReadyOr(other, FALLBACK),
			FALLBACK,
			"unwrapReadyOr should fall back on another kind",
		);

		assertEquals(
			unwrapReadyOrElse(held, () => FALLBACK),
			VALUE,
			"unwrapReadyOrElse should give the value",
		);

		assertEquals(
			unwrapReadyOrElse(other, (value) => (value === other ? FALLBACK : VALUE)),
			FALLBACK,
			"unwrapReadyOrElse should compute the fallback from the value",
		);
	});
});

Deno.test("the Async unwraps return the function that starts the async work, or panic or fall back otherwise", async (t) => {
	/** Starts async work that never resolves, with no cleanup. */
	const START: AsyncContinuation<number> = () => undefined;

	/** Takes the next step, to a ready value. */
	const NEXT: DeferredContinuation<number> = () => Ready(1);

	/** What a fallback gives instead. */
	const FALLBACK: AsyncContinuation<number> = () => undefined;

	// Given: a Async continuation and another kind
	const held: Continuation<number> = Async(START);
	const other: Continuation<number> = Deferred(NEXT);

	// When: each is unwrapped

	// Then: the Async value gives the function that starts the async work; the other panics or falls back
	await t.step("expectAsync and unwrapAsync", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be Async";

		assertEquals(
			expectAsync(held, EXPECTATION),
			START,
			"expectAsync should give the function that starts the async work",
		);

		assertEquals(
			unwrapAsync(held),
			START,
			"unwrapAsync should give the function that starts the async work",
		);

		assertThrows(
			() => expectAsync(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectAsync on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapAsync(other),
			Panic,
			"Continuation unwrapAsync failed!",
			"unwrapAsync on another kind should panic",
		);
	});
	await t.step("unwrapAsyncOr and unwrapAsyncOrElse", () => {
		assertEquals(
			unwrapAsyncOr(held, FALLBACK),
			START,
			"unwrapAsyncOr should give the function that starts the async work",
		);

		assertEquals(
			unwrapAsyncOr(other, FALLBACK),
			FALLBACK,
			"unwrapAsyncOr should fall back on another kind",
		);

		assertEquals(
			unwrapAsyncOrElse(held, () => FALLBACK),
			START,
			"unwrapAsyncOrElse should give the function that starts the async work",
		);

		assertEquals(
			unwrapAsyncOrElse(other, (value) => (value === other ? FALLBACK : START)),
			FALLBACK,
			"unwrapAsyncOrElse should compute the fallback from the value",
		);
	});
});

Deno.test("the Deferred unwraps return the function that takes the next step, or panic or fall back otherwise", async (t) => {
	/** Takes the next step, to a ready value. */
	const NEXT: DeferredContinuation<number> = () => Ready(1);

	/** The computation's value. */
	const VALUE: number = 42;

	/** What a fallback gives instead. */
	const FALLBACK: DeferredContinuation<number> = () => Ready(0);

	// Given: a Deferred continuation and another kind
	const held: Continuation<number> = Deferred(NEXT);
	const other: Continuation<number> = Ready(VALUE);

	// When: each is unwrapped

	// Then: the Deferred value gives the function that takes the next step; the other panics or falls back
	await t.step("expectDeferred and unwrapDeferred", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be Deferred";

		assertEquals(
			expectDeferred(held, EXPECTATION),
			NEXT,
			"expectDeferred should give the function that takes the next step",
		);

		assertEquals(
			unwrapDeferred(held),
			NEXT,
			"unwrapDeferred should give the function that takes the next step",
		);

		assertThrows(
			() => expectDeferred(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectDeferred on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapDeferred(other),
			Panic,
			"Continuation unwrapDeferred failed!",
			"unwrapDeferred on another kind should panic",
		);
	});
	await t.step("unwrapDeferredOr and unwrapDeferredOrElse", () => {
		assertEquals(
			unwrapDeferredOr(held, FALLBACK),
			NEXT,
			"unwrapDeferredOr should give the function that takes the next step",
		);

		assertEquals(
			unwrapDeferredOr(other, FALLBACK),
			FALLBACK,
			"unwrapDeferredOr should fall back on another kind",
		);

		assertEquals(
			unwrapDeferredOrElse(held, () => FALLBACK),
			NEXT,
			"unwrapDeferredOrElse should give the function that takes the next step",
		);

		assertEquals(
			unwrapDeferredOrElse(other, (value) =>
				value === other ? FALLBACK : NEXT,
			),
			FALLBACK,
			"unwrapDeferredOrElse should compute the fallback from the value",
		);
	});
});

Deno.test("the Chained unwraps return the function that opens the steps, or panic or fall back otherwise", async (t) => {
	/** Two steps to run in order. */
	const STEPS: ChainedSteps<number, never, number> = {
		firstStep: () => Ready(Ok(1)),
		nextStep: () => Ready(2),
	};

	/** The computation's value. */
	const VALUE: number = 42;

	/** What a fallback gives instead. */
	const FALLBACK: ChainedContinuation<number> = unwrapChained(Chained(STEPS));

	// Given: a Chained continuation and another kind
	const held: Continuation<number> = Chained(STEPS);
	const other: Continuation<number> = Ready(VALUE);

	// When: each is unwrapped

	// Then: the Chained value opens to the steps; the other panics or falls back
	await t.step("expectChained and unwrapChained", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be Chained";

		assert(
			opensTo({ open: expectChained(held, EXPECTATION), steps: STEPS }),
			"expectChained should give the function that opens the steps",
		);

		assert(
			opensTo({ open: unwrapChained(held), steps: STEPS }),
			"unwrapChained should give the function that opens the steps",
		);

		assertThrows(
			() => expectChained(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectChained on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapChained(other),
			Panic,
			"Continuation unwrapChained failed!",
			"unwrapChained on another kind should panic",
		);
	});
	await t.step("unwrapChainedOr and unwrapChainedOrElse", () => {
		assertEquals(
			unwrapChainedOr(held, FALLBACK),
			unwrapChained(held),
			"unwrapChainedOr should give the function that opens the steps",
		);

		assertEquals(
			unwrapChainedOr(other, FALLBACK),
			FALLBACK,
			"unwrapChainedOr should fall back on another kind",
		);

		assertEquals(
			unwrapChainedOrElse(held, () => FALLBACK),
			unwrapChained(held),
			"unwrapChainedOrElse should give the function that opens the steps",
		);

		assertEquals(
			unwrapChainedOrElse(other, (value) => {
				return value === other ? FALLBACK : unwrapChained(held);
			}),
			FALLBACK,
			"unwrapChainedOrElse should compute the fallback from the value",
		);
	});
});

Deno.test("a failed unwrap panics with enum's UnexpectedVariant issue, holding the continuation and its payload", () => {
	// Given: an Async continuation, which is not Ready
	/** Starts async work that never resolves, with no cleanup. */
	const START: AsyncContinuation<number> = () => undefined;

	/** The caller's expectation, which the panic should carry. */
	const EXPECTATION = "must be Ready";

	const other: Continuation<number> = Async(START);

	// When: it is expected to be Ready
	const thrown = assertThrows(
		() => expectReady(other, EXPECTATION),
		Panic,
		EXPECTATION,
		"expectReady on another kind should panic with the expectation",
	);

	// Then: the cause is an issue saying Ready was expected, holding the value and its payload
	const cause = readIssue(thrown.cause);

	assert(cause !== undefined, "the panic's cause should be an issue");

	assertEquals(
		code(cause),
		"enum/UnexpectedVariant",
		"the issue's code should say the variant was unexpected",
	);

	assertEquals(
		value(cause),
		{ expected: ["Ready"], actual: other, cause: START },
		"the issue should hold the kind expected, the continuation, and its payload as the cause",
	);
});
