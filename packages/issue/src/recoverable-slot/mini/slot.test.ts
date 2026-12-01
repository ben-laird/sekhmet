/**
 * `RecoverableSlot` (#164): who wins a race, what a panic, a throw and
 * re-entrancy do, and what the types refuse (#246).
 */

import { match } from "@sekhmet/enum/core/mini";
import * as result from "@sekhmet/enum/result/mini";
import * as outcome from "@sekhmet/panic/outcome/mini";
import type { Struct } from "@sekhmet/primordials/struct";
import {
	isPending,
	map,
	resolved,
	type Vow,
	value,
	vowWithResolver,
} from "@sekhmet/vow/mini";
import { assert, assertEquals, assertThrows } from "@std/assert";
import {
	AlreadyHandled,
	type Attempt,
	Failed,
	Handled,
	Panicked,
} from "@/src/attempt/mini/core.ts";
import * as recoverable from "@/src/recoverable/mini/mod.ts";
import { Recovery, succeed, sync } from "@/src/recovery/mini/core.ts";
import { state } from "./accessors.ts";
import { type RecoverableSlot, recoverableSlot } from "./core.ts";
import { attempt, handle, recoverWith } from "./handling.ts";
import { isHandled, isUnhandled } from "./predicates.ts";

/** An unhandled slot for a missing config's path. */
function missingConfig(): RecoverableSlot<string, number> {
	return recoverableSlot<string, number>(recoverable.Unhandled("app.json"));
}

/** A recovery that settles only when the test resolves it. */
function deferred(): {
	recovery: Recovery<string, number, string>;
	settle: (ended: outcome.Outcome<number, string>) => void;
} {
	const { vow, resolve } = vowWithResolver<outcome.Outcome<number, string>>();
	return { recovery: new Recovery(() => vow), settle: resolve };
}

/** What a vow that has settled holds. */
function settled<T>(vow: Vow<T>): T {
	return match(value(vow))({
		Some: (held) => held,
		None: () => {
			throw new Error("the vow should have settled");
		},
	});
}

Deno.test("racing attempts both run; the first to finish wins, and a late failure still reports the handling", () => {
	// Given: one slot and three attempts on it, all running
	const slot = missingConfig();
	const first = deferred();
	const second = deferred();
	const third = deferred();
	const slow = attempt(slot, first.recovery);
	const quick = attempt(slot, second.recovery);
	const failing = attempt(slot, third.recovery);

	// When: the second finishes
	second.settle(outcome.Ok(2));

	// Then: it handled the slot, and the first isn't told
	assertEquals(settled(quick), Handled(2), "the first to finish should win");

	assert(isPending(slow), "an attempt still running should stay pending");

	// When: the others finish
	first.settle(outcome.Ok(1));
	third.settle(outcome.Err("offline"));

	// Then: both report the winner's residue, and theirs are dropped
	assertEquals(
		[settled(slow), settled(failing)],
		[AlreadyHandled(2), AlreadyHandled(2)],
		"a later success and a later failure should both be AlreadyHandled",
	);
});

Deno.test("a failed or panicked attempt leaves the slot unhandled, to be attempted again", () => {
	// Given: a slot, and recoveries that fail and panic
	const slot = missingConfig();
	const failing = new Recovery<string, number, string>(() => {
		return resolved(outcome.Err("offline"));
	});
	const panicking = new Recovery<string, number, string>(() => {
		return resolved(outcome.Panicked("bug"));
	});

	// When: each is attempted, then one that succeeds
	const ended = [failing, panicking, succeed<string, number>(8080)].map(
		(recovery) => settled<Attempt<number, string>>(attempt(slot, recovery)),
	);

	// Then: the first two left it for the third
	assertEquals(
		ended,
		[Failed("offline"), Panicked("bug"), Handled(8080)],
		"only a success should handle the slot",
	);
});

Deno.test("a panic is never hidden behind another attempt's success", () => {
	// Given: a slot handled while a recovery that panics is running
	const slot = missingConfig();
	const { recovery, settle } = deferred();
	const ended = attempt(slot, recovery);
	handle(slot, 8080);

	// When: it panics
	settle(outcome.Panicked("bug"));

	// Then: the attempt is Panicked, though the slot is handled
	assertEquals(settled(ended), Panicked("bug"), "the panic should be reported");

	assert(isHandled(slot), "the slot should keep the other residue");
});

Deno.test("a recovery that handles its own slot wins over its own result", () => {
	// Given: a recovery that handles the slot it is repairing
	const slot = missingConfig();
	const reentrant = sync<string, number, string>(() => {
		handle(slot, 1);
		return result.Ok(2);
	});

	// When: the slot is attempted with it
	const ended = settled(attempt(slot, reentrant));

	// Then: the inner handling came first
	assertEquals(
		ended,
		AlreadyHandled(1),
		"the residue handled from inside should win",
	);
});

Deno.test("a recovery may attempt its own slot with another recovery", () => {
	// Given: a recovery that hands its slot to another one
	const slot = missingConfig();
	const delegating = new Recovery<string, number, string>(() => {
		return map(attempt(slot, succeed<string, number>(1)), () => outcome.Ok(2));
	});

	// When: the slot is attempted with it
	const ended = settled(attempt(slot, delegating));

	// Then: the inner attempt won (one with itself would recurse forever)
	assertEquals(ended, AlreadyHandled(1), "the inner attempt should win");
});

Deno.test("a callback that throws in a sync chain reaches the caller, and leaves the slot unhandled", () => {
	// Given: a slot, and a repair with a bug
	const slot = missingConfig();
	const buggy = sync<string, number, string>(() => {
		throw new Error("bug");
	});

	// When: it is attempted
	const misuse = () => attempt(slot, buggy);

	// Then: the attempt throws rather than settling (#127's neighbor)
	assertThrows(misuse, Error, "bug", "a sync throw should propagate");

	assert(isUnhandled(slot), "the slot should be free to attempt again");
});

Deno.test("a callback that throws in an async chain leaves its attempt pending and the slot unhandled (#127)", () => {
	// Given: an attempt whose mapping throws once its recovery settles
	const slot = missingConfig();
	const { vow, resolve } = vowWithResolver<outcome.Outcome<number, string>>();
	const buggy = new Recovery<string, number, string>(() => {
		return map(vow, () => {
			throw new Error("bug");
		});
	});
	const ended = attempt(slot, buggy);

	// When: it settles
	assertThrows(
		() => resolve(outcome.Ok(1)),
		Error,
		"bug",
		"the throw should reach whoever resolved",
	);

	// Then: that attempt never ends, and the slot isn't stuck with it
	assert(isPending(ended), "the attempt should stay pending");

	assertEquals(handle(slot, 8080), Handled(8080), "the slot should be usable");
});

Deno.test("recoverWith() gives the residue, or the same slot still unhandled", () => {
	// Given: a slot standing in for a residue
	const slot = missingConfig();
	const failing = new Recovery<string, number, string>(() => {
		return resolved(outcome.Err("offline"));
	});

	// When: it is recovered with one that fails, then one that succeeds
	const ended = [failing, succeed<string, number>(8080)].map((recovery) => {
		return settled(recoverWith({ result: result.Err(slot), recovery }));
	});

	// Then: the failure kept the slot, and the success took its residue
	assertEquals(
		ended,
		[outcome.Err(slot), outcome.Ok(8080)],
		"a failure should hand the slot back",
	);
});

Deno.test("a narrowed snapshot stays true after the slot is handled", () => {
	// Given: a snapshot, narrowed
	const slot = missingConfig();
	const before = state(slot);

	assert(recoverable.isUnhandled(before), "the snapshot should be unhandled");

	// When: the slot is handled
	handle(slot, 8080);

	// Then: the snapshot still holds its value
	assertEquals(
		recoverable.unwrapUnhandled(before),
		"app.json",
		"the snapshot should not change",
	);
});

Deno.test("a slot can't be widened, by its class or a Struct view of its params (#246)", () => {
	// Given: a slot
	const slot = missingConfig();

	// When / Then: widening either parameter is refused
	// @ts-expect-error: a wider slot could be handled with a string
	const wideR: RecoverableSlot<string, unknown> = slot;
	// @ts-expect-error: invariant in T too, as the owner's direction has it
	const wideT: RecoverableSlot<unknown, number> = slot;

	// When / Then: so is the route #246 found, which Issue accepts today
	const view: Struct<{
		state: recoverable.Recoverable<string, unknown>;
	}> = slot;
	// @ts-expect-error: the view drops `accepts`, so it is no slot
	const wideByView: RecoverableSlot<string, unknown> = view;

	void [wideR, wideT, wideByView];
});
