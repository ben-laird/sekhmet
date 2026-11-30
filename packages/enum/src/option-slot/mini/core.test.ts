/** Building an option slot, and why a slot can't be viewed as a wider one. */

import { assert, assertEquals, assertStrictEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { None, type Option, Some } from "@/src/option/mini/mod.ts";
import { OptionSlot, optionSlot } from "./core.ts";
import { insert, state, take } from "./mod.ts";

Deno.test("optionSlot() builds a slot holding the option it is given", () => {
	// Given: an option
	const initial = Some(42);

	// When: a slot is built from it
	const slot = optionSlot(initial);

	// Then: the slot holds that option
	assert(slot instanceof OptionSlot, "optionSlot() should build an OptionSlot");

	assertStrictEquals(
		state(slot),
		initial,
		"a new slot should hold the option it was built from",
	);
});

Deno.test("optionSlot() infers its type from an annotation", () => {
	// Given: an annotated slot, and one built from None() with a type argument
	const annotated: OptionSlot<string> = optionSlot(None());
	const explicit = optionSlot<string>(None());

	// When: each is read
	const states = [state(annotated), state(explicit)];

	// Then: both hold None, typed by the annotation or the argument
	assertType<IsExact<typeof explicit, OptionSlot<string>>>(true);

	assertEquals(states, [None(), None()], "both slots should start out empty");
});

Deno.test("slots built from one None() don't affect each other", () => {
	// Given: two slots built from the same None(), which a helper shares
	/** The value inserted into the first slot. */
	const INSERTED = 7;

	const shared: Option<number> = None();
	const first = optionSlot(shared);
	const second = optionSlot(shared);

	// When: a value is inserted into the first
	insert(first, INSERTED);

	// Then: only the first holds it
	assertEquals(
		state(first),
		Some(INSERTED),
		"the first slot should hold the inserted value",
	);

	assertEquals(state(second), None(), "the second slot should still be empty");

	assertEquals(shared, None(), "the shared None() should still be a None");
});

Deno.test("a slot doesn't change the option it was built from", () => {
	// Given: a slot built from a Some
	/** The value the option holds. */
	const VALUE = "ada";

	const initial = Some(VALUE);
	const slot = optionSlot(initial);

	// When: the slot is emptied
	take(slot);

	// Then: the option still holds its value
	assertEquals(
		initial,
		Some(VALUE),
		"emptying the slot should leave the option as it was",
	);
});

Deno.test("a mini slot can't be widened or narrowed, so nothing writes the wrong type", () => {
	// Given: a slot of strings
	const slot = optionSlot<string>(None());

	// When / Then: #98's first hole, viewing it as a wider slot, is rejected
	// @ts-expect-error: an OptionSlot<unknown> could insert a number
	const widened: OptionSlot<unknown> = slot;

	// @ts-expect-error: an OptionSlot<string | number> could insert a number
	const joined: OptionSlot<string | number> = slot;

	// Then: so is viewing it as a narrower one, whose reads would be wrong
	// @ts-expect-error: the slot may hold any string
	const narrowed: OptionSlot<"ada"> = slot;

	// Then: and inserting another type into the slot itself
	// @ts-expect-error: a number is not a string
	const write = () => insert(slot, 7);

	void [widened, joined, narrowed, write];
});

Deno.test("a subclass of a slot can't be widened to its base", () => {
	// Given: a subclass, across which TypeScript doesn't check `in out`
	class NamedSlot<in out T> extends OptionSlot<T> {}
	const slot = new NamedSlot<string>({ state: None() });

	// When / Then: only its own type fits the base
	const base: OptionSlot<string> = slot;

	// @ts-expect-error: an OptionSlot<unknown> could insert a number
	const widened: OptionSlot<unknown> = slot;

	void [base, widened];
});
