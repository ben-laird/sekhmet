/** The main LatchSlot, in method form: it hands out main Latches. */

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
import { Active, Inactive, Latch } from "@/src/latch/main/mod.ts";
import type * as latchMini from "@/src/latch/mini/mod.ts";
import { None, Some } from "@/src/option/main/mod.ts";
import * as mini from "../mini/mod.ts";
import { LatchSlot, latchSlot } from "./mod.ts";

Deno.test("main LatchSlot is a mini one, and fromMini shares its state", () => {
	// Given: a mini slot, and its main view
	const original = mini.latchSlot<number, string>(Active(42));
	const view = LatchSlot.fromMini(original);

	// When: the view is deactivated
	view.deactivate("paused");

	// Then: the mini slot switched too
	assertInstanceOf(
		view,
		mini.LatchSlot,
		"a main view should be a mini LatchSlot",
	);

	assert(
		mini.isInactive(original),
		"deactivating the view should deactivate the mini slot",
	);

	assertStrictEquals(
		LatchSlot.fromMini(view),
		view,
		"fromMini() should return a main slot unchanged",
	);
});

Deno.test("a main slot's switches return the slot itself, so they chain", () => {
	// Given: an active main slot
	const slot = latchSlot<number, string>(Active(1));

	// When: it is switched by every function that returns the slot
	const returned = [
		slot.deactivate("a"),
		slot.activate(2),
		slot.deactivateWith((n) => `was ${n}`),
		slot.activateWith((s) => s.length),
		slot.deactivateIf(Some("b")),
		slot.activateIf(None()),
		slot.deactivateWhen(() => None()),
		slot.activateWhen((s) => Some(s.length)),
	];

	// Then: each returned the main slot, which holds the last switch's value
	for (const result of returned) {
		assertStrictEquals(result, slot, "a switch should return the slot itself");
	}

	assertEquals(
		slot.state(),
		Active("b".length),
		"the slot should hold what the last switch made it",
	);
});

Deno.test("every Latch a main slot hands out is a main one", () => {
	// Given: an active main slot
	const slot = latchSlot<number, string>(Active(1));

	// When: reading it and replacing what it holds
	const first = slot.state();
	const second = slot.deactivateReplace("off");
	const third = slot.activateReplace(2);
	const last = slot.state();

	// Then: each latch is main, and is what the slot held
	for (const latch of [first, second, third, last]) {
		assertInstanceOf(latch, Latch, "a slot should hand out main Latches");
	}

	assertEquals(
		[first, second, third, last],
		[Active(1), Active(1), Inactive("off"), Active(2)],
		"each call should return the latch the slot held before it",
	);

	assertEquals(
		last.map((n) => n + 1).unwrap(),
		3,
		"a latch handed out should chain its methods",
	);
});

Deno.test("a main slot's narrowed snapshot never goes stale", () => {
	// Given: a main slot, its snapshot narrowed by a main guard
	/** The value the slot is active with. */
	const ACTIVE_VALUE = 42;

	const slot = latchSlot<number, string>(Active(ACTIVE_VALUE));
	const held = slot.state();

	assert(held.isActive(), "the slot should start out active");

	// When: the slot is deactivated
	slot.deactivate("stopped");

	// Then: the snapshot still holds its number, and the slot doesn't
	const value: number = coreMini.union(held);

	assertEquals(
		value,
		ACTIVE_VALUE,
		"the narrowed snapshot should still hold its number",
	);

	assert(slot.isInactive(), "the slot itself should be inactive");
});

Deno.test("a main slot's predicates are booleans, so they don't narrow it", () => {
	// Given: a main slot
	const slot = latchSlot<number, string>(Active(42));

	// When: it is tested
	assert(slot.isActive(), "the slot should start out active");

	// Then: it keeps its type
	assertType<IsExact<typeof slot, LatchSlot<number, string>>>(true);
	assertType<IsExact<ReturnType<typeof slot.isActive>, boolean>>(true);
	assertType<IsExact<ReturnType<typeof slot.isInactive>, boolean>>(true);
});

Deno.test("a main slot can't be widened, as a main or a mini slot", () => {
	// Given: a main slot of a number and a string
	const slot = latchSlot<number, string>(Active(42));

	// When / Then: #98's first hole, viewing it as a wider main slot, is rejected
	// @ts-expect-error: a LatchSlot<number, unknown> could deactivate with 7
	const wideInactive: LatchSlot<number, unknown> = slot;

	// @ts-expect-error: a LatchSlot<unknown, string> could activate with "x"
	const wideActive: LatchSlot<unknown, string> = slot;

	// Then: so is viewing it as a wider mini slot, across the subclass
	// @ts-expect-error: a mini LatchSlot<number, unknown> could deactivate with 7
	const wideMiniInactive: mini.LatchSlot<number, unknown> = slot;

	// @ts-expect-error: a mini LatchSlot<unknown, string> could activate with "x"
	const wideMiniActive: mini.LatchSlot<unknown, string> = slot;

	// Then: and narrowing it either way
	// @ts-expect-error: the slot may be active with any number
	const narrowed: LatchSlot<42, string> = slot;

	// @ts-expect-error: the slot may be inactive with any string
	const narrowedMini: mini.LatchSlot<number, "paused"> = slot;

	// Then: while its own type fits the mini one, as a parameter needs
	const same: mini.LatchSlot<number, string> = slot;

	void [wideInactive, wideActive, wideMiniInactive, wideMiniActive];
	void [narrowed, narrowedMini, same];
});

Deno.test("fromMini can't widen a slot", () => {
	// Given: a mini slot of a number and a string
	const slot = mini.latchSlot<number, string>(Active(42));

	// When / Then: its main view is a slot of the same types only
	const view: LatchSlot<number, string> = LatchSlot.fromMini(slot);

	// @ts-expect-error: a LatchSlot<number, unknown> could deactivate with 7
	const widened: LatchSlot<number, unknown> = LatchSlot.fromMini(slot);

	void [view, widened];
});

Deno.test("a main slot can't be widened in the reverse order either", () => {
	// Given: a main slot, narrowed and viewed as mini first
	const slot = latchSlot<number, string>(Active(42));
	// @ts-expect-error: the slot may hold a wider value
	const narrowedMini: mini.LatchSlot<number, "paused"> = slot;

	// When / Then: widening is still rejected, mini before main
	// @ts-expect-error: the wider slot could be switched with any value
	const widenedMini: mini.LatchSlot<unknown, unknown> = slot;

	// @ts-expect-error: the wider slot could be switched with any value
	const widened: LatchSlot<unknown, unknown> = slot;

	// @ts-expect-error: the slot may hold a wider value
	const narrowedAgain: LatchSlot<number, "paused"> = slot;

	// Then: a mini slot isn't a main one
	// @ts-expect-error: a mini slot has no methods
	const main: LatchSlot<number, string> = mini.latchSlot<number, string>(
		Active(42),
	);

	void [narrowedMini, widenedMini, widened, narrowedAgain, main];
});

Deno.test("a main slot can't be widened through a Struct of its state", () => {
	// Given: a main slot
	const slot = latchSlot<number, string>(Active(42));

	// When: it is viewed as a Struct, or params, of a wider state
	const hop: Struct<{ state: latchMini.Latch<unknown, unknown> }> = slot;
	const params: { state: latchMini.Latch<unknown, unknown> } =
		getStructParams(slot);

	// Then: neither makes a wider slot over the same state
	// @ts-expect-error: a Struct of a state alone doesn't say what it accepts
	const widened: mini.LatchSlot<unknown, unknown> = hop;
	// @ts-expect-error: the params don't say what they accept
	const built = () => new LatchSlot<unknown, unknown>(params);

	void [widened, built];
});

Deno.test("main snapshots compare by content, not identity", () => {
	// Given: a main slot switched by a write
	const slot = latchSlot<number, string>(Active(42));
	slot.deactivate("paused");

	// When: it is read twice with no switch between
	const first = slot.state();
	const second = slot.state();

	// Then: the snapshots are equal, though each read wraps the latch anew
	assertEquals(first, second, "two reads should be equal");

	assertNotStrictEquals(first, second, "each read should be its own wrapper");
});
