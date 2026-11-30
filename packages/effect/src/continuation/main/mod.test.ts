/**
 * The main `Continuation`: a mini continuation with its predicates, accessors
 * and unwraps as methods, and `fromMini` to view a mini one as main.
 */

import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import * as mini from "../mini/mod.ts";
import { Async, type AsyncContinuation, Continuation, Ready } from "./mod.ts";

Deno.test("main Continuation is a mini one, and fromMini views a mini one", () => {
	/** The computation's value. */
	const VALUE: number = 42;

	// Given: a mini continuation, its main view, and a main one
	const miniValue = mini.Ready(VALUE);
	const view = Continuation.fromMini(miniValue);
	const main = Ready(VALUE);

	// When: each is checked against both classes

	// Then: both are main and mini, and a main value views as itself
	assertInstanceOf(
		view,
		Continuation,
		"fromMini should view a mini continuation as a main one",
	);

	assertInstanceOf(
		main,
		mini.Continuation,
		"a main continuation should also be a mini one",
	);

	assertEquals(
		view,
		main,
		"the main view should equal the main continuation of the same kind",
	);

	assertStrictEquals(
		Continuation.fromMini(main),
		main,
		"fromMini should return a main continuation unchanged",
	);
});

Deno.test("main Continuation methods test and read the continuation", () => {
	/** The computation's value. */
	const VALUE: number = 42;

	/** Starts async work that never resolves, with no cleanup. */
	const START: AsyncContinuation<number> = () => undefined;

	// Given: a main Ready continuation and another kind
	const held = Ready(VALUE);
	const other = Async(START);

	// When: they are tested and read with their methods

	// Then: each holds for its own kind, and the payload reads as main
	assert(
		held.isReady() && !other.isReady(),
		"isReady() should hold for a Ready continuation only",
	);

	assert(
		other.isAsync() && !held.isAsync(),
		"isAsync() should hold for a Async continuation only",
	);

	assertEquals(
		held.ready().unwrap(),
		VALUE,
		"ready() should give a main Option of the value",
	);

	assertEquals(
		held.unwrapReady(),
		VALUE,
		"unwrapReady() should give the value",
	);
});
