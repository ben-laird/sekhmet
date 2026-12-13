/**
 * `store` and its commit: an update flushes once, however many cells it
 * writes; a cell's edges are the computations that read its field; a
 * copy-on-write copy keeps its base's record, so its cells and view carry
 * on; and what a store hands out is frozen.
 */

import { readIssue } from "@sekhmet/issue/issue";
import { definePanicRuntime, Panic } from "@sekhmet/panic";
import { assert, assertEquals, assertThrows } from "@std/assert";
import type { SignalCell } from "../cell.ts";
import { effect } from "../effect.ts";
import { type Realm, realm, stateOf } from "../realm.ts";
import { root } from "../scope.ts";
import { storeKernel } from "./kernel.ts";
import { store } from "./store.ts";

/** A realm that counts the flushes it is asked to schedule, run at once. */
function countingRealm(): {
	readonly world: Realm;
	readonly flushes: { count: number };
} {
	const flushes = { count: 0 };
	const world = realm({
		panics: definePanicRuntime(),
		scheduleFlush: (flush) => {
			flushes.count++;
			flush();
		},
	});
	return { world, flushes };
}

/** How many computations read a cell now. */
function observers(cell: SignalCell<void> | undefined): number {
	return cell?.marks.receiver.meta.audience().observers() ?? 0;
}

Deno.test("an update writing many cells flushes once", () => {
	// Given: three effects, each reading its own field
	const { world, flushes } = countingRealm();
	const pair = store({ realm: world, initial: { a: 1, b: 2, c: 3 } });
	const runs: string[] = [];
	root({
		realm: world,
		run: () => {
			for (const key of ["a", "b", "c"] as const) {
				effect({
					realm: world,
					run: () => void runs.push(`${key}${pair.reader.get()[key]}`),
				});
			}
		},
	});
	const before = flushes.count;

	// When: one update changes all three fields
	pair.writer.update((draft) => {
		draft.a = 10;
		draft.b = 20;
		draft.c = 30;
	});

	// Then: one flush ran all three effects
	assertEquals(flushes.count - before, 1, "the update should flush once");

	assertEquals(
		runs.slice(3),
		["a10", "b20", "c30"],
		"each effect should run once after the update",
	);
});

Deno.test("a cell's edges are its readers, and a copy keeps its record's cells", () => {
	// Given: two effects reading a row's quantity
	const world = realm({ panics: definePanicRuntime() });
	const { pair, kernel } = storeKernel({
		state: stateOf(world),
		initial: { rows: [{ qty: 1, name: "book" }] },
		label: undefined,
	});
	const read = (): void => void pair.reader.get().rows[0]?.qty;
	const { lifetime } = root({
		realm: world,
		run: () => {
			effect({ realm: world, run: read });
			effect({ realm: world, run: read });
		},
	});
	const row = pair.reader.peek().rows[0] ?? {};
	const qty = kernel.records.get(row)?.cells.get("qty");

	// When: the row's name changes, copying the row
	pair.writer.update((draft) => {
		const first = draft.rows[0];
		if (first !== undefined) first.name = "pen";
	});
	const copy = pair.reader.peek().rows[0] ?? {};

	// Then: the copy has the same record, the same cell, still read twice
	assert(copy !== row, "the update should have copied the row");

	assert(
		kernel.records.get(copy) === kernel.records.get(row),
		"the copy should keep its base's record",
	);

	assertEquals(observers(qty), 2, "both effects should still read the cell");

	lifetime.end();

	assertEquals(observers(qty), 0, "ended effects should leave no edge");
});

Deno.test("a store hands out frozen objects, and refuses a primitive root", () => {
	// Given: a store
	const world = realm({ panics: definePanicRuntime() });
	const pair = store({ realm: world, initial: { n: 1 } });

	// When: a primitive root is given, at runtime
	const panic = assertThrows(
		() => store({ realm: world, initial: Object(1) }),
		Panic,
		undefined,
		"a boxed number should be refused",
	);

	// Then: the pair, reader, writer and meta are frozen; the root was refused
	for (const handed of [pair, pair.reader, pair.writer, pair.reader.meta]) {
		assert(Object.isFrozen(handed), "what a store hands out should be frozen");
	}

	assertEquals(
		readIssue(panic.cause)?.value(),
		{ path: "$", found: "a class instance" },
		"a boxed primitive should be refused as a class instance",
	);
});

/** The value the async recipe writes, before and after its `await`. */
const WRITTEN = 77;

Deno.test("an async recipe panics before its commit, and its rejection is handled", async () => {
	// Given: a store at n = 1
	const world = realm({ panics: definePanicRuntime() });
	const pair = store({ realm: world, initial: { n: 1 } });

	// When: an update's recipe is async, writing before and after an await
	const panic = assertThrows(
		() => {
			pair.writer.update(async (draft) => {
				draft.n = WRITTEN;
				await null;
				// The draft is dead by now: this write rejects the promise
				draft.n = WRITTEN;
			});
		},
		Panic,
		undefined,
		"an async recipe should panic",
	);
	// A rejection left unhandled would fail this test once the loop turns
	await new Promise((resolve) => setTimeout(resolve, 0));

	// Then: it panicked with atum/AsyncRecipe and committed nothing
	assertEquals(
		readIssue(panic.cause)?.code(),
		"atum/AsyncRecipe",
		"the panic should carry atum/AsyncRecipe",
	);

	assertEquals(pair.reader.peek().n, 1, "nothing should be committed");
});
