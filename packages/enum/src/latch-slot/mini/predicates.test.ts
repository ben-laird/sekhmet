/** Testing a latch slot, with booleans that don't narrow it. */

import { assert, assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Active } from "@/src/latch/mini/mod.ts";
import {
	activate,
	deactivate,
	isActive,
	isInactive,
	type LatchSlot,
	latchSlot,
} from "./mod.ts";

Deno.test("isActive() and isInactive() say where the slot stands now", () => {
	// Given: an active slot
	const slot = latchSlot<number, string>(Active(42));
	const test = () => ({ active: isActive(slot), inactive: isInactive(slot) });

	// When: it is tested active, deactivated and activated again
	const active = test();
	deactivate(slot, "paused");
	const deactivated = test();
	activate(slot, 1);
	const activated = test();

	// Then: each test answers for the slot at that time
	assertEquals(
		active,
		{ active: true, inactive: false },
		"an active slot should be isActive()",
	);

	assertEquals(
		deactivated,
		{ active: false, inactive: true },
		"a deactivated slot should be isInactive()",
	);

	assertEquals(
		activated,
		{ active: true, inactive: false },
		"an activated slot should be isActive()",
	);
});

Deno.test("isActive() doesn't narrow the slot, so a switch can't make it stale", () => {
	// Given: an active slot
	const slot = latchSlot<number, string>(Active(42));

	// When: it is tested
	assert(isActive(slot), "the slot should start out active");

	// Then: it keeps its type, as a slot's predicates are booleans
	assertType<IsExact<typeof slot, LatchSlot<number, string>>>(true);
	assertType<IsExact<ReturnType<typeof isActive>, boolean>>(true);
	assertType<IsExact<ReturnType<typeof isInactive>, boolean>>(true);
});
