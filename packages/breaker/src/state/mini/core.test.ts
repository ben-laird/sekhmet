/**
 * How the `BreakerState` constructors build a snapshot: one variant per
 * state, each an `Enum` holding its own value.
 */

import { Enum, union, unionKinds } from "@sekhmet/enum/core/mini";
import { assertEquals, assertInstanceOf } from "@std/assert";
import { BreakerState, Closed, HalfOpen, Open } from "./core.ts";

Deno.test("each constructor builds its variant of BreakerState", () => {
	/** A closed breaker's count: two failures in a row, in era 6. */
	const COUNT = { failures: 2, era: 6 };

	/** When the breaker opened, by its clock. */
	const SINCE = 1_000;

	// Given: one snapshot of each kind
	const states = [Closed(COUNT), Open(SINCE), HalfOpen(1)];

	// When: each is read as an enum

	// Then: each is a BreakerState, with its kind and what it holds
	for (const state of states) {
		assertInstanceOf(
			state,
			BreakerState,
			"each constructor should build a BreakerState",
		);

		assertInstanceOf(state, Enum, "each snapshot should be an Enum");
	}

	assertEquals(
		states.map(unionKinds),
		["Closed", "Open", "HalfOpen"],
		"each constructor should build its own kind",
	);

	assertEquals(
		states.map(union),
		[COUNT, SINCE, 1],
		"each snapshot should hold the value it was built with",
	);
});
