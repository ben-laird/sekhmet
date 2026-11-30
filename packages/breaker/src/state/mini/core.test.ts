import { Enum, union, unionKinds } from "@sekhmet/enum/core/mini";
import { assertEquals, assertInstanceOf } from "@std/assert";
import { BreakerState, Closed, HalfOpen, Open } from "./core.ts";

Deno.test("each constructor builds its variant of BreakerState", () => {
	// Given: one snapshot of each kind
	const states = [Closed({ failures: 2, era: 6 }), Open(1_000), HalfOpen(1)];

	// When: each is read as an enum

	// Then: each is a BreakerState, with its kind and what it holds
	for (const state of states) {
		assertInstanceOf(state, BreakerState);

		assertInstanceOf(state, Enum);
	}

	assertEquals(states.map(unionKinds), ["Closed", "Open", "HalfOpen"]);

	assertEquals(states.map(union), [{ failures: 2, era: 6 }, 1_000, 1]);
});
