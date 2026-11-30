/** Building an option slot, and why a slot can't be viewed as a wider one. */

import { getStructParams, Struct } from "@sekhmet/primordials/struct";
import { assert, assertEquals, assertStrictEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { None, type Option, Some } from "@/src/option/mini/mod.ts";
import { OptionSlot, type OptionSlotParams, optionSlot } from "./core.ts";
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
	const slot = new NamedSlot(getStructParams(optionSlot<string>(None())));

	// When / Then: only its own type fits the base
	const base: OptionSlot<string> = slot;

	// @ts-expect-error: an OptionSlot<unknown> could insert a number
	const widened: OptionSlot<unknown> = slot;

	void [base, widened];
});

Deno.test("a mini slot can't be widened in the reverse order either", () => {
	// Given: a slot of strings, narrowed first so the variance is cached
	const slot = optionSlot<string>(None());
	// @ts-expect-error: the slot may hold any string
	const narrowed: OptionSlot<"ada"> = slot;

	// When / Then: widening is still rejected, and so is narrowing again
	// @ts-expect-error: an OptionSlot<unknown> could insert a number
	const widened: OptionSlot<unknown> = slot;

	// @ts-expect-error: the slot may hold any string
	const narrowedAgain: OptionSlot<"ada"> = slot;

	// Then: a slot of the wider type doesn't fit the narrower one
	// @ts-expect-error: the slot may hold anything
	const fromWide: OptionSlot<string> = optionSlot<unknown>(None());

	void [narrowed, widened, narrowedAgain, fromWide];
});

Deno.test("a slot can't be widened through a Struct of its state", () => {
	// Given: a slot of strings
	const slot = optionSlot<string>(None());

	// When: it is viewed as a Struct of a wider state, which drops `accepts`
	const hop: Struct<{ state: Option<unknown> }> = slot;

	// Then: the view isn't a slot again
	// @ts-expect-error: a Struct of a state alone doesn't say what it accepts
	const widened: OptionSlot<unknown> = hop;

	// Then: nor is a Struct that keeps `accepts` as a function
	// @ts-expect-error: the slot accepts only strings
	const kept: Struct<OptionSlotParams<unknown>> = slot;

	void [widened, kept];
});

Deno.test("a slot's params can't be widened into another slot", () => {
	// Given: a slot of strings
	const slot = optionSlot<string>(None());

	// When: its params are read as a wider state
	const params: { state: Option<unknown> } = getStructParams(slot);

	// Then: they don't build a wider slot over the same state
	// @ts-expect-error: the params don't say what they accept
	const widened = () => new OptionSlot<unknown>(params);

	void widened;
});

Deno.test("a Struct with a read-only state isn't a slot", () => {
	// Given: a Struct subclass whose state is read-only
	class Fixed extends Struct<{ readonly state: Option<string> }> {}
	const fixed = new Fixed({ state: None() });

	// When / Then: it isn't a slot that could replace that state
	// @ts-expect-error: the Struct doesn't say what it accepts
	const slot: OptionSlot<string> = fixed;

	void slot;
});

Deno.test("two slots holding equal options are equal", () => {
	// Given: two slots built apart
	/** The value both slots hold. */
	const VALUE = "ada";

	const first = optionSlot(Some(VALUE));
	const second = optionSlot(Some(VALUE));

	// When / Then: they compare as equal
	assertEquals(first, second, "slots should compare by what they hold");
});
