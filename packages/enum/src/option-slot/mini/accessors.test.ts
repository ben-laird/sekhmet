/** Reading an option slot: the snapshot `state` hands out. */

import { assert, assertEquals, assertStrictEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { union } from "@/src/core/mini/mod.ts";
import { isSome, None, type Option, Some } from "@/src/option/mini/mod.ts";
import { insert, optionSlot, replace, state, take } from "./mod.ts";

Deno.test("state() reads the option the slot holds now", () => {
	// Given: an empty slot
	/** The value inserted into the slot. */
	const INSERTED = 42;

	const slot = optionSlot<number>(None());

	// When: it is read before and after an insert
	const before = state(slot);
	insert(slot, INSERTED);
	const after = state(slot);

	// Then: each read is what the slot held then
	assertType<IsExact<typeof after, Option<number>>>(true);

	assertEquals(before, None(), "the first read should find the slot empty");

	assertEquals(
		after,
		Some(INSERTED),
		"the second read should find the inserted value",
	);
});

Deno.test("state() gives the same snapshot until a write", () => {
	// Given: a slot
	const slot = optionSlot(Some(42));

	// When: it is read twice
	const first = state(slot);
	const second = state(slot);

	// Then: both reads are one option
	assertStrictEquals(
		first,
		second,
		"two reads with no write between should be the same option",
	);
});

Deno.test("a snapshot never changes after a later write", () => {
	// Given: a slot and a snapshot of it
	/** The value the slot held when the snapshot was taken. */
	const HELD = "ada";

	const slot = optionSlot(Some(HELD));
	const snapshot = state(slot);

	// When: the slot is replaced, emptied and filled again
	replace(slot, "grace");
	take(slot);
	insert(slot, "joan");

	// Then: the snapshot still holds the first value
	assertEquals(
		snapshot,
		Some(HELD),
		"the snapshot should hold what the slot held when it was read",
	);
});

Deno.test("a narrowed snapshot never goes stale", () => {
	// Given: a slot, its snapshot narrowed, and a helper that empties the slot
	/** The name the slot holds. */
	const NAME = "ada";

	const slot = optionSlot(Some(NAME));
	const empty = (): void => {
		take(slot);
	};
	const held = state(slot);

	assert(isSome(held), "the slot should start out full");

	// When: the helper empties the slot
	empty();

	// Then: #98's second hole is closed: the snapshot still holds its string
	const name: string = union(held);

	assertEquals(name, NAME, "the narrowed snapshot should still hold its name");

	assertEquals(state(slot), None(), "the slot itself should be empty");
});
