/** Testing an option slot, with booleans that don't narrow it. */

import { assert, assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { None, Some } from "@/src/option/mini/mod.ts";
import {
	insert,
	isNone,
	isSome,
	type OptionSlot,
	optionSlot,
	take,
} from "./mod.ts";

Deno.test("isSome() and isNone() say what the slot holds now", () => {
	// Given: an empty slot
	const slot = optionSlot<number>(None());
	const test = () => ({ some: isSome(slot), none: isNone(slot) });

	// When: it is tested empty, filled and emptied again
	const empty = test();
	insert(slot, 42);
	const filled = test();
	take(slot);
	const emptied = test();

	// Then: each test answers for the slot at that time
	assertEquals(
		empty,
		{ some: false, none: true },
		"an empty slot should be isNone()",
	);

	assertEquals(
		filled,
		{ some: true, none: false },
		"a filled slot should be isSome()",
	);

	assertEquals(
		emptied,
		{ some: false, none: true },
		"an emptied slot should be isNone()",
	);
});

Deno.test("isSome() doesn't narrow the slot, so a write can't make it stale", () => {
	// Given: a slot holding a name
	const slot = optionSlot(Some("ada"));

	// When: it is tested
	assert(isSome(slot), "the slot should start out full");

	// Then: it keeps its type, as a slot's predicates are booleans
	assertType<IsExact<typeof slot, OptionSlot<string>>>(true);
	assertType<IsExact<ReturnType<typeof isSome>, boolean>>(true);
	assertType<IsExact<ReturnType<typeof isNone>, boolean>>(true);
});
