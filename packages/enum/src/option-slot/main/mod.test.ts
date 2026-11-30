/** The main OptionSlot, in method form: it hands out main Options. */

import { getStructParams, type Struct } from "@sekhmet/primordials/struct";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertNotStrictEquals,
	assertStrictEquals,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import * as coreMini from "@/src/core/mini/mod.ts";
import { None, Option, Some } from "@/src/option/main/mod.ts";
import type * as optionMini from "@/src/option/mini/mod.ts";
import * as mini from "../mini/mod.ts";
import { OptionSlot, optionSlot } from "./mod.ts";

Deno.test("main OptionSlot is a mini one, and fromMini shares its state", () => {
	// Given: a mini slot, and its main view
	/** The value inserted through the view. */
	const INSERTED = 42;

	const original = mini.optionSlot<number>(None());
	const view = OptionSlot.fromMini(original);

	// When: a value is inserted through the view
	view.insert(INSERTED);

	// Then: the mini slot holds it too
	assertInstanceOf(
		view,
		mini.OptionSlot,
		"a main view should be a mini OptionSlot",
	);

	assertEquals(
		Option.fromMini(mini.state(original)),
		Some(INSERTED),
		"inserting through the view should fill the mini slot",
	);

	assertStrictEquals(
		OptionSlot.fromMini(view),
		view,
		"fromMini() should return a main slot unchanged",
	);
});

Deno.test("every Option a main slot hands out is a main one", () => {
	// Given: a main slot of each value the methods below need
	const slot = optionSlot<number>(None());

	// When: reading it and writing to it
	const empty = slot.state();
	const replaced = slot.replace(1);
	const read = slot.state();
	const refused = slot.takeIf((n) => n > 1);
	const taken = slot.take();

	// Then: each option is main, and chains
	for (const option of [empty, replaced, read, refused, taken]) {
		assertInstanceOf(option, Option, "a slot should hand out main Options");
	}

	assertEquals(
		[empty, replaced, read, refused, taken],
		[None(), None(), Some(1), None(), Some(1)],
		"each call should return what the slot held, or the value it took",
	);

	assertEquals(
		taken.map((n) => n + 1).unwrap(),
		2,
		"a taken option should chain its methods",
	);
});

Deno.test("main insert, getOrInsert and getOrInsertWith return the slot's value", () => {
	// Given: an empty main slot
	/** The value the slot is filled with, and then keeps. */
	const FIRST = 1;

	const slot = optionSlot<number>(None());

	// When: filling it three ways
	const values = [
		slot.getOrInsertWith(() => FIRST),
		slot.getOrInsert(2),
		slot.insert(3),
	];

	// Then: the first value stays until insert() replaces it
	assertEquals(
		values,
		[FIRST, FIRST, 3],
		"only insert() should replace the value the slot holds",
	);
});

Deno.test("a main slot's narrowed snapshot never goes stale", () => {
	// Given: a main slot, its snapshot narrowed by a main guard
	/** The name the slot holds. */
	const NAME = "ada";

	const slot = optionSlot(Some(NAME));
	const held = slot.state();

	assert(held.isSome(), "the slot should start out full");

	// When: the slot is emptied
	slot.take();

	// Then: the snapshot still holds its string, and the slot none
	const name: string = coreMini.union(held);

	assertEquals(name, NAME, "the narrowed snapshot should still hold its name");

	assert(slot.isNone(), "the slot itself should be empty");
});

Deno.test("a main slot's predicates are booleans, so they don't narrow it", () => {
	// Given: a main slot
	const slot = optionSlot(Some("ada"));

	// When: it is tested
	assert(slot.isSome(), "the slot should start out full");

	// Then: it keeps its type
	assertType<IsExact<typeof slot, OptionSlot<string>>>(true);
	assertType<IsExact<ReturnType<typeof slot.isSome>, boolean>>(true);
	assertType<IsExact<ReturnType<typeof slot.isNone>, boolean>>(true);
});

Deno.test("main takeIf() narrows the value by a type guard, and not by a boolean", () => {
	// Given: a main slot of a union holding a number
	/** A number, which the guard accepts. */
	const VALUE = 42;

	const slot = optionSlot<string | number>(Some(VALUE));

	// When: taking with a boolean predicate, then with a type guard
	const whole = slot.takeIf((x) => x !== VALUE);
	const subject = slot.takeIf((x): x is number => typeof x === "number");

	// Then: only the guard narrows what is taken
	assertType<IsExact<typeof whole, Option<string | number>>>(true);
	assertType<IsExact<typeof subject, Option<number>>>(true);

	assertEquals(
		[whole, subject],
		[None(), Some(VALUE)],
		"only the passing predicate should take the value",
	);
});

Deno.test("a main slot can't be widened, as a main or a mini slot", () => {
	// Given: a main slot of strings
	const slot = optionSlot<string>(None());

	// When / Then: #98's first hole, viewing it as a wider main slot, is rejected
	// @ts-expect-error: an OptionSlot<unknown> could insert a number
	const widened: OptionSlot<unknown> = slot;

	// Then: so is viewing it as a wider mini slot, across the subclass
	// @ts-expect-error: a mini OptionSlot<unknown> could insert a number
	const widenedMini: mini.OptionSlot<unknown> = slot;

	// @ts-expect-error: a mini OptionSlot<string | number> could insert a number
	const joinedMini: mini.OptionSlot<string | number> = slot;

	// Then: and narrowing it either way
	// @ts-expect-error: the slot may hold any string
	const narrowed: OptionSlot<"ada"> = slot;

	// @ts-expect-error: the slot may hold any string
	const narrowedMini: mini.OptionSlot<"ada"> = slot;

	// Then: while its own type fits the mini one, as a parameter needs
	const same: mini.OptionSlot<string> = slot;

	void [widened, widenedMini, joinedMini, narrowed, narrowedMini, same];
});

Deno.test("fromMini can't widen a slot", () => {
	// Given: a mini slot of strings
	const slot = mini.optionSlot<string>(None());

	// When / Then: its main view is a slot of strings only
	const view: OptionSlot<string> = OptionSlot.fromMini(slot);

	// @ts-expect-error: an OptionSlot<unknown> could insert a number
	const widened: OptionSlot<unknown> = OptionSlot.fromMini(slot);

	void [view, widened];
});

Deno.test("a main slot can't be widened in the reverse order either", () => {
	// Given: a main slot, narrowed and viewed as mini first
	const slot = optionSlot<string>(None());
	// @ts-expect-error: the slot may hold a wider value
	const narrowedMini: mini.OptionSlot<"ada"> = slot;

	// When / Then: widening is still rejected, mini before main
	// @ts-expect-error: an OptionSlot<unknown> could insert a number
	const widenedMini: mini.OptionSlot<unknown> = slot;

	// @ts-expect-error: an OptionSlot<unknown> could insert a number
	const widened: OptionSlot<unknown> = slot;

	// @ts-expect-error: the slot may hold a wider value
	const narrowedAgain: OptionSlot<"ada"> = slot;

	// Then: a mini slot isn't a main one
	// @ts-expect-error: a mini slot has no methods
	const main: OptionSlot<string> = mini.optionSlot<string>(None());

	void [narrowedMini, widenedMini, widened, narrowedAgain, main];
});

Deno.test("a main slot can't be widened through a Struct of its state", () => {
	// Given: a main slot
	const slot = optionSlot<string>(None());

	// When: it is viewed as a Struct, or params, of a wider state
	const hop: Struct<{ state: optionMini.Option<unknown> }> = slot;
	const params: { state: optionMini.Option<unknown> } = getStructParams(slot);

	// Then: neither makes a wider slot over the same state
	// @ts-expect-error: a Struct of a state alone doesn't say what it accepts
	const widened: mini.OptionSlot<unknown> = hop;
	// @ts-expect-error: the params don't say what they accept
	const built = () => new OptionSlot<unknown>(params);

	void [widened, built];
});

Deno.test("main snapshots compare by content, not identity", () => {
	// Given: a main slot filled by a write
	/** The value the slot is filled with. */
	const VALUE = 42;

	const slot = optionSlot<number>(None());
	slot.insert(VALUE);

	// When: it is read twice with no write between
	const first = slot.state();
	const second = slot.state();

	// Then: the snapshots are equal, though each read wraps the option anew
	assertEquals(first, second, "two reads should be equal");

	assertNotStrictEquals(first, second, "each read should be its own wrapper");
});
