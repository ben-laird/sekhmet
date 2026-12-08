/**
 * The main `BreakerState`: a mini snapshot with its predicates, accessors
 * and unwraps as methods, and `fromMini` to view a mini one as main.
 */

import * as enumMini from "@sekhmet/enum/core/mini";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import * as mini from "../mini/mod.ts";
import { BreakerState, Closed, Open } from "./mod.ts";

Deno.test("main BreakerState is a mini one, and fromMini views a mini one", () => {
	/** When the breaker opened, by its clock. */
	const SINCE = 1_000;

	// Given: a mini snapshot, its main view, and a main snapshot
	const miniState = mini.Open(SINCE);
	const view = BreakerState.fromMini(miniState);
	const main = Open(SINCE);

	// When: each is checked against both classes

	// Then: both are main and mini, and a main snapshot views as itself
	assertInstanceOf(
		view,
		BreakerState,
		"fromMini should view a mini snapshot as a main one",
	);

	assertInstanceOf(
		main,
		mini.BreakerState,
		"a main snapshot should also be a mini one",
	);

	assertEquals(
		view,
		main,
		"the main view should equal the main snapshot of the same state",
	);

	assertStrictEquals(
		BreakerState.fromMini(main),
		main,
		"fromMini should return a main snapshot unchanged",
	);
});

Deno.test("main BreakerState methods narrow the snapshot", () => {
	/** How many failures in a row the closed breaker has counted. */
	const FAILURES = 2;

	/** The generation the breaker closed at. */
	const ERA = 6;

	// Given: a main closed snapshot
	const state = Closed({ failures: FAILURES, era: ERA });

	// When: it is tested with its methods

	// Then: they hold, and the narrowed count reads directly
	assert(
		state.isClosedAnd(({ failures }) => failures === FAILURES),
		"isClosedAnd should hold for its count",
	);

	assert(
		!state.isOpen() && !state.isHalfOpen(),
		"a closed snapshot should be neither open nor half open",
	);
	if (state.isClosed()) {
		assertEquals(
			enumMini.union(state).era,
			ERA,
			"the narrowed snapshot should read its era directly",
		);
	}
});
