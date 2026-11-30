/**
 * The main `FiberState`: a mini fiber state with its predicates, accessors
 * and unwraps as methods, and `fromMini` to view a mini one as main.
 */

import { Ok } from "@sekhmet/enum/result";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import { Ready } from "@/src/continuation/main/mod.ts";
import { Success } from "@/src/effect/main/mod.ts";
import * as mini from "../mini/mod.ts";
import {
	FiberState,
	Queued,
	type QueuedFiberState,
	Running,
	type RunningFiberState,
} from "./mod.ts";

Deno.test("main FiberState is a mini one, and fromMini views a mini one", () => {
	/** A queued fiber's record: the effect it will run, and no joiners. */
	const QUEUED_STATE: QueuedFiberState<void, number, string> = {
		effect: Success(1),
		finalizers: [],
	};

	// Given: a mini fiber state, its main view, and a main one
	const miniValue = mini.Queued(QUEUED_STATE);
	const view = FiberState.fromMini(miniValue);
	const main = Queued(QUEUED_STATE);

	// When: each is checked against both classes

	// Then: both are main and mini, and a main value views as itself
	assertInstanceOf(
		view,
		FiberState,
		"fromMini should view a mini fiber state as a main one",
	);

	assertInstanceOf(
		main,
		mini.FiberState,
		"a main fiber state should also be a mini one",
	);

	assertEquals(
		view,
		main,
		"the main view should equal the main fiber state of the same kind",
	);

	assertStrictEquals(
		FiberState.fromMini(main),
		main,
		"fromMini should return a main fiber state unchanged",
	);
});

Deno.test("main FiberState methods test and read the fiber state", () => {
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

	// Given: a main Queued fiber state and another kind
	const held = Queued(QUEUED_STATE);
	const other = Running(RUNNING_STATE);

	// When: they are tested and read with their methods

	// Then: each holds for its own kind, and the payload reads as main
	assert(
		held.isQueued() && !other.isQueued(),
		"isQueued() should hold for a Queued fiber state only",
	);

	assert(
		other.isRunning() && !held.isRunning(),
		"isRunning() should hold for a Running fiber state only",
	);

	assertEquals(
		held.queued().unwrap(),
		QUEUED_STATE,
		"queued() should give a main Option of the queued fiber's record",
	);

	assertEquals(
		held.unwrapQueued(),
		QUEUED_STATE,
		"unwrapQueued() should give the queued fiber's record",
	);
});
