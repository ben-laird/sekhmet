/** Building a latch slot, and why a slot can't be viewed as a wider one. */

import { assert, assertEquals, assertStrictEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Active, Inactive, type Latch } from "@/src/latch/mini/mod.ts";
import { LatchSlot, latchSlot } from "./core.ts";
import { activate, deactivate, state } from "./mod.ts";

Deno.test("latchSlot() builds a slot holding the latch it is given", () => {
	// Given: a latch
	const initial: Latch<number, string> = Active(42);

	// When: a slot is built from it
	const slot = latchSlot(initial);

	// Then: the slot holds that latch
	assert(slot instanceof LatchSlot, "latchSlot() should build a LatchSlot");

	assertStrictEquals(
		state(slot),
		initial,
		"a new slot should hold the latch it was built from",
	);
});

Deno.test("latchSlot() infers its types from an annotation", () => {
	// Given: an annotated slot, and one built with type arguments
	/** The value both slots are active with. */
	const ACTIVE_VALUE = 42;

	const annotated: LatchSlot<number, string> = latchSlot(Active(ACTIVE_VALUE));
	const explicit = latchSlot<number, string>(Active(ACTIVE_VALUE));

	// When: each is read
	const states = [state(annotated), state(explicit)];

	// Then: both are active, typed by the annotation or the arguments
	assertType<IsExact<typeof explicit, LatchSlot<number, string>>>(true);

	assertEquals(
		states,
		[Active(ACTIVE_VALUE), Active(ACTIVE_VALUE)],
		"both slots should start out active",
	);
});

Deno.test("slots built from one latch don't affect each other or it", () => {
	// Given: two slots built from the same latch
	/** The value the shared latch is active with. */
	const ACTIVE_VALUE = 42;

	/** The value the first slot is deactivated with. */
	const REASON = "paused";

	const shared: Latch<number, string> = Active(ACTIVE_VALUE);
	const first = latchSlot(shared);
	const second = latchSlot(shared);

	// When: the first is deactivated
	deactivate(first, REASON);

	// Then: only the first switched
	assertEquals(
		state(first),
		Inactive(REASON),
		"the first slot should be inactive",
	);

	assertEquals(
		[state(second), shared],
		[Active(ACTIVE_VALUE), Active(ACTIVE_VALUE)],
		"the second slot and the shared latch should still be active",
	);
});

Deno.test("a mini slot can't be widened or narrowed, so nothing writes the wrong type", () => {
	// Given: a slot of a number and a string
	const slot = latchSlot<number, string>(Active(42));

	// When / Then: #98's first hole, viewing it as a wider slot, is rejected
	// @ts-expect-error: a LatchSlot<number, unknown> could deactivate with 7
	const wideInactive: LatchSlot<number, unknown> = slot;

	// @ts-expect-error: a LatchSlot<unknown, string> could activate with "x"
	const wideActive: LatchSlot<unknown, string> = slot;

	// Then: so is viewing it as a narrower one, whose reads would be wrong
	// @ts-expect-error: the slot may be active with any number
	const narrowActive: LatchSlot<42, string> = slot;

	// @ts-expect-error: the slot may be inactive with any string
	const narrowInactive: LatchSlot<number, "paused"> = slot;

	// Then: and switching the slot itself with another type
	const writes = [
		// @ts-expect-error: a number is not a string
		() => deactivate(slot, 7),
		// @ts-expect-error: a string is not a number
		() => activate(slot, "x"),
	];

	void [wideInactive, wideActive, narrowActive, narrowInactive, writes];
});

Deno.test("a subclass of a slot can't be widened to its base", () => {
	// Given: a subclass, across which TypeScript doesn't check `in out`
	class NamedSlot<in out A, in out I> extends LatchSlot<A, I> {}
	const slot = new NamedSlot<number, string>({ state: Active(42) });

	// When / Then: only its own types fit the base
	const base: LatchSlot<number, string> = slot;

	// @ts-expect-error: a LatchSlot<number, unknown> could deactivate with 7
	const wideInactive: LatchSlot<number, unknown> = slot;

	// @ts-expect-error: a LatchSlot<unknown, string> could activate with "x"
	const wideActive: LatchSlot<unknown, string> = slot;

	void [base, wideInactive, wideActive];
});
