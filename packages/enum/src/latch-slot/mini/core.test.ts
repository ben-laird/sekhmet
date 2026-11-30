/** Building a latch slot, and why a slot can't be viewed as a wider one. */

import { getStructParams, Struct } from "@sekhmet/primordials/struct";
import { assert, assertEquals, assertStrictEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Active, Inactive, type Latch } from "@/src/latch/mini/mod.ts";
import { LatchSlot, type LatchSlotParams, latchSlot } from "./core.ts";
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
	const slot = new NamedSlot(
		getStructParams(latchSlot<number, string>(Active(42))),
	);

	// When / Then: only its own types fit the base
	const base: LatchSlot<number, string> = slot;

	// @ts-expect-error: a LatchSlot<number, unknown> could deactivate with 7
	const wideInactive: LatchSlot<number, unknown> = slot;

	// @ts-expect-error: a LatchSlot<unknown, string> could activate with "x"
	const wideActive: LatchSlot<unknown, string> = slot;

	void [base, wideInactive, wideActive];
});

Deno.test("a mini slot can't be widened in the reverse order either", () => {
	// Given: a slot, narrowed first so the variance is cached
	const slot = latchSlot<number, string>(Active(42));
	// @ts-expect-error: the slot may be inactive with any string
	const narrowed: LatchSlot<number, "paused"> = slot;

	// When / Then: widening is still rejected, and so is narrowing again
	// @ts-expect-error: a LatchSlot<unknown, string> could activate with "x"
	const wideActive: LatchSlot<unknown, string> = slot;

	// @ts-expect-error: a LatchSlot<number, unknown> could deactivate with 7
	const wideInactive: LatchSlot<number, unknown> = slot;

	// @ts-expect-error: the slot may be inactive with any string
	const narrowedAgain: LatchSlot<number, "paused"> = slot;

	// Then: a slot of the wider types doesn't fit the narrower ones
	const wide = latchSlot<unknown, unknown>(Active(42));
	// @ts-expect-error: the slot may hold anything
	const fromWide: LatchSlot<number, string> = wide;

	void [narrowed, wideActive, wideInactive, narrowedAgain, fromWide];
});

Deno.test("a slot can't be widened through a Struct of its state", () => {
	// Given: a slot of a number and a string
	const slot = latchSlot<number, string>(Active(42));

	// When: it is viewed as a Struct of a wider state, which drops `accepts`
	const hop: Struct<{ state: Latch<unknown, unknown> }> = slot;

	// Then: the view isn't a slot again
	// @ts-expect-error: a Struct of a state alone doesn't say what it accepts
	const widened: LatchSlot<unknown, unknown> = hop;

	// Then: nor is a Struct that keeps `accepts` as a function
	// @ts-expect-error: the slot accepts only a number and a string
	const kept: Struct<LatchSlotParams<unknown, unknown>> = slot;

	void [widened, kept];
});

Deno.test("a slot's params can't be widened into another slot", () => {
	// Given: a slot of a number and a string
	const slot = latchSlot<number, string>(Active(42));

	// When: its params are read as a wider state
	const params: { state: Latch<unknown, unknown> } = getStructParams(slot);

	// Then: they don't build a wider slot over the same state
	// @ts-expect-error: the params don't say what they accept
	const widened = () => new LatchSlot<unknown, unknown>(params);

	void widened;
});

Deno.test("a Struct with a read-only state isn't a slot", () => {
	// Given: a Struct subclass whose state is read-only
	class Fixed extends Struct<{ readonly state: Latch<number, string> }> {}
	const fixed = new Fixed({ state: Active(42) });

	// When / Then: it isn't a slot that could replace that state
	// @ts-expect-error: the Struct doesn't say what it accepts
	const slot: LatchSlot<number, string> = fixed;

	void slot;
});

Deno.test("two slots holding equal latches are equal", () => {
	// Given: two slots built apart
	/** The value both slots hold. */
	const VALUE = 42;

	const first = latchSlot<number, string>(Active(VALUE));
	const second = latchSlot<number, string>(Active(VALUE));

	// When / Then: they compare as equal
	assertEquals(first, second, "slots should compare by what they hold");
});
