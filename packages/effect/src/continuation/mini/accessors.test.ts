/**
 * How the `Continuation` accessors read what one kind holds: each is `Some`
 * for its own kind and `None` for the others.
 */

import { isNone, unwrap } from "@sekhmet/enum/option/mini";
import { Ok } from "@sekhmet/enum/result/mini";
import { assert, assertEquals } from "@std/assert";
import { async, chained, deferred, ready } from "./accessors.ts";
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

Deno.test("ready is Some for Ready only", () => {
	/** The computation's value. */
	const VALUE: number = 42;

	/** Starts async work that never resolves, with no cleanup. */
	const START: AsyncContinuation<number> = () => undefined;

	// Given: a Ready continuation and another kind
	const held: Continuation<number> = Ready(VALUE);
	const other: Continuation<number> = Async(START);

	// When: each is read for the value
	const some = ready(held);
	const none = ready(other);

	// Then: only the Ready value has it
	assertEquals(
		unwrap(some),
		VALUE,
		"a Ready continuation should give the value",
	);

	assert(isNone(none), "a Async continuation should give None");
});

Deno.test("async is Some for Async only", () => {
	/** Starts async work that never resolves, with no cleanup. */
	const START: AsyncContinuation<number> = () => undefined;

	/** Takes the next step, to a ready value. */
	const NEXT: DeferredContinuation<number> = () => Ready(1);

	// Given: a Async continuation and another kind
	const held: Continuation<number> = Async(START);
	const other: Continuation<number> = Deferred(NEXT);

	// When: each is read for the function that starts the async work
	const some = async(held);
	const none = async(other);

	// Then: only the Async value has it
	assertEquals(
		unwrap(some),
		START,
		"a Async continuation should give the function that starts the async work",
	);

	assert(isNone(none), "a Deferred continuation should give None");
});

Deno.test("deferred is Some for Deferred only", () => {
	/** Takes the next step, to a ready value. */
	const NEXT: DeferredContinuation<number> = () => Ready(1);

	/** The computation's value. */
	const VALUE: number = 42;

	// Given: a Deferred continuation and another kind
	const held: Continuation<number> = Deferred(NEXT);
	const other: Continuation<number> = Ready(VALUE);

	// When: each is read for the function that takes the next step
	const some = deferred(held);
	const none = deferred(other);

	// Then: only the Deferred value has it
	assertEquals(
		unwrap(some),
		NEXT,
		"a Deferred continuation should give the function that takes the next step",
	);

	assert(isNone(none), "a Ready continuation should give None");
});

Deno.test("chained is Some for Chained only", () => {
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

	// When: each is read for the function that opens the steps
	const some = chained(held);
	const none = chained(other);

	// Then: only the Chained value has it, opening to the very steps
	assert(
		unwrap(some)((opened) => Object.is(opened, STEPS)),
		"a Chained continuation should give the function that opens its steps",
	);

	assert(isNone(none), "a Ready continuation should give None");
});
