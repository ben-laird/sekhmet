/**
 * The main `SchedulerState`: a mini scheduler state with its predicates as methods, and `fromMini` to view a mini one as main.
 */

import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import * as mini from "../mini/mod.ts";
import { Idle, Scheduled, SchedulerState } from "./mod.ts";

Deno.test("main SchedulerState is a mini one, and fromMini views a mini one", () => {
	// Given: a mini scheduler state, its main view, and a main one
	const miniValue = mini.Idle();
	const view = SchedulerState.fromMini(miniValue);
	const main = Idle();

	// When: each is checked against both classes

	// Then: both are main and mini, and a main value views as itself
	assertInstanceOf(
		view,
		SchedulerState,
		"fromMini should view a mini scheduler state as a main one",
	);

	assertInstanceOf(
		main,
		mini.SchedulerState,
		"a main scheduler state should also be a mini one",
	);

	assertEquals(
		view,
		main,
		"the main view should equal the main scheduler state of the same kind",
	);

	assertStrictEquals(
		SchedulerState.fromMini(main),
		main,
		"fromMini should return a main scheduler state unchanged",
	);
});

Deno.test("main SchedulerState methods test and read the scheduler state", () => {
	// Given: a main Idle scheduler state and another kind
	const held = Idle();
	const other = Scheduled();

	// When: they are tested and read with their methods

	// Then: each holds for its own kind, and the payload reads as main
	assert(
		held.isIdle() && !other.isIdle(),
		"isIdle() should hold for a Idle scheduler state only",
	);

	assert(
		other.isScheduled() && !held.isScheduled(),
		"isScheduled() should hold for a Scheduled scheduler state only",
	);
});
