/** Reading a latch slot: the snapshot `state` hands out. */

import { assert, assertEquals, assertStrictEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { union } from "@/src/core/mini/mod.ts";
import {
	Active,
	Inactive,
	isActive,
	type Latch,
} from "@/src/latch/mini/mod.ts";
import {
	activate,
	activateReplace,
	deactivate,
	latchSlot,
	state,
} from "./mod.ts";

Deno.test("state() reads the latch the slot holds now", () => {
	// Given: an active slot
	/** The value the slot is active with. */
	const ACTIVE_VALUE = 42;

	/** The value the slot is deactivated with. */
	const REASON = "paused";

	const slot = latchSlot<number, string>(Active(ACTIVE_VALUE));

	// When: it is read before and after it is deactivated
	const before = state(slot);
	const again = state(slot);
	deactivate(slot, REASON);
	const after = state(slot);

	// Then: each read is what the slot held then
	assertType<IsExact<typeof after, Latch<number, string>>>(true);

	assertStrictEquals(
		before,
		again,
		"two reads with no switch between should be the same latch",
	);

	assertEquals(
		before,
		Active(ACTIVE_VALUE),
		"the first read should find the slot active",
	);

	assertEquals(
		after,
		Inactive(REASON),
		"the last read should find the slot inactive",
	);
});

Deno.test("a snapshot never changes after a later switch", () => {
	// Given: a slot and a snapshot of it
	/** The value the slot held when the snapshot was taken. */
	const HELD = 42;

	const slot = latchSlot<number, string>(Active(HELD));
	const snapshot = state(slot);

	// When: the slot is deactivated, activated and replaced
	deactivate(slot, "paused");
	activate(slot, 1);
	activateReplace(slot, 2);

	// Then: the snapshot still holds the first value
	assertEquals(
		snapshot,
		Active(HELD),
		"the snapshot should hold what the slot held when it was read",
	);
});

Deno.test("a narrowed snapshot never goes stale", () => {
	// Given: a slot, its snapshot narrowed, and a helper that stops the slot
	/** The value the slot is active with. */
	const ACTIVE_VALUE = 42;

	/** The value the helper deactivates with. */
	const REASON = "stopped";

	const slot = latchSlot<number, string>(Active(ACTIVE_VALUE));
	const stop = (): void => {
		deactivate(slot, REASON);
	};
	const held = state(slot);

	assert(isActive(held), "the slot should start out active");

	// When: the helper stops the slot
	stop();

	// Then: #98's second hole is closed: the snapshot still holds its number
	const value: number = union(held);

	assertEquals(
		value,
		ACTIVE_VALUE,
		"the narrowed snapshot should still hold its number",
	);

	assertEquals(
		state(slot),
		Inactive(REASON),
		"the slot itself should be inactive",
	);
});
