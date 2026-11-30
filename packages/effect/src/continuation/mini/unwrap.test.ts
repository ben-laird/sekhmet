/**
 * How the `Continuation` unwraps read one kind's payload: they give it for
 * their own kind, and for another kind panic (`expect…`, `unwrap…`) or fall
 * back (`unwrap…Or`, `unwrap…OrElse`).
 */

import { assertEquals, assertThrows } from "@std/assert";
import {
	Async,
	type AsyncContinuation,
	type Continuation,
	Deferred,
	type DeferredContinuation,
	Ready,
} from "./core.ts";
import {
	expectAsync,
	expectDeferred,
	expectReady,
	unwrapAsync,
	unwrapAsyncOr,
	unwrapAsyncOrElse,
	unwrapDeferred,
	unwrapDeferredOr,
	unwrapDeferredOrElse,
	unwrapReady,
	unwrapReadyOr,
	unwrapReadyOrElse,
} from "./unwrap.ts";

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
			Error,
			EXPECTATION,
			"expectReady on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapReady(other),
			Error,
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
			Error,
			EXPECTATION,
			"expectAsync on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapAsync(other),
			Error,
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
			Error,
			EXPECTATION,
			"expectDeferred on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapDeferred(other),
			Error,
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
