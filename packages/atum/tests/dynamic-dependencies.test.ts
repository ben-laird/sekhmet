/**
 * Dynamic dependencies: a computation depends on what its last run read,
 * not on everything it could read. An effect behind a condition listens to
 * the branch it took and stops listening to the one it dropped; a memo
 * whose sources change between runs still hands its reader one consistent
 * value per change; a shared upstream computes once per change however
 * often its readers swap; and a memo nobody reads anymore stops computing
 * until it is read again. Everything here is seen through behavior (what
 * runs, and how often a compute is called) and through each cell's node in
 * nun's event graph, whose listeners are the computations reading it now.
 *
 * Exercises `@sekhmet/atum`'s `realm`, `signal`, `memo`, `effect` and
 * `root`.
 */

import {
	effect,
	memo,
	type Realm,
	realm,
	root,
	type SignalReader,
	signal,
} from "@sekhmet/atum";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

/** A memo's reader, with how many times its compute has run. */
interface Counted<T> {
	readonly reader: SignalReader<T>;
	readonly computes: { count: number };
}

/** How many computations read a cell now: its node's listeners in nun's graph. */
function listening(reader: SignalReader<unknown>): number {
	return reader.meta.node().listeners().length;
}

/** A fresh realm under its own panic runtime. */
function freshWorld(): Realm {
	return realm({ panics: definePanicRuntime() });
}

/** A memo over `compute` that counts each time it computes. */
function countedMemo<T>({
	world,
	compute,
}: {
	readonly world: Realm;
	readonly compute: () => T;
}): Counted<T> {
	const computes = { count: 0 };
	const reader = memo({
		realm: world,
		compute: () => {
			computes.count++;
			return compute();
		},
	});
	return { reader, computes };
}

/** Starts an effect in its own root that logs what `observe` returns. */
function logEach<T>({
	world,
	observe,
}: {
	readonly world: Realm;
	readonly observe: () => T;
}): readonly T[] {
	const seen: T[] = [];
	root({
		realm: world,
		run: () => effect({ realm: world, run: () => void seen.push(observe()) }),
	});
	return seen;
}

Deno.test("an effect follows the branch it read and ignores the one it dropped", () => {
	/** The left branch's first value. */
	const LEFT = 1;

	/** The right branch's first value. */
	const RIGHT = 2;

	/** A later value written to the left branch. */
	const LEFT_AGAIN = 10;

	/** A later value written to the right branch. */
	const RIGHT_AGAIN = 20;

	/** A third value written to the left branch. */
	const LEFT_LAST = 100;

	// Given: an effect that reads `left` while `useLeft` holds, else `right`
	const world = freshWorld();
	const useLeft = signal({ realm: world, initial: true });
	const left = signal({ realm: world, initial: LEFT });
	const right = signal({ realm: world, initial: RIGHT });
	const seen = logEach({
		world,
		observe: () => {
			return useLeft.reader.get() ? left.reader.get() : right.reader.get();
		},
	});

	// When: the condition switches to the right branch
	useLeft.writer.set(false);

	// Then: the effect reran and now reads `right`, and `left` lost its listener
	assertEquals(
		seen,
		[LEFT, RIGHT],
		"switching the branch should rerun the effect on the right value",
	);

	assertEquals(
		[listening(left.reader), listening(right.reader)],
		[0, 1],
		"the switched branch should leave `left` with no listener",
	);

	// When: the dropped `left` changes, then the followed `right` does
	left.writer.set(LEFT_AGAIN);
	right.writer.set(RIGHT_AGAIN);

	// Then: only the write to `right` ran the effect
	assertEquals(
		seen,
		[LEFT, RIGHT, RIGHT_AGAIN],
		"a write to the dropped branch should run nothing",
	);

	// When: the condition switches back, and `left` changes again
	useLeft.writer.set(true);
	left.writer.set(LEFT_LAST);

	// Then: switching back restored the edge to `left`
	assertEquals(
		seen,
		[LEFT, RIGHT, RIGHT_AGAIN, LEFT_AGAIN, LEFT_LAST],
		"switching back should make `left` drive the effect again",
	);

	assertEquals(
		[listening(left.reader), listening(right.reader)],
		[1, 0],
		"switching back should move the one listener from `right` to `left`",
	);
});

Deno.test("a memo whose sources change between runs shows its reader no glitch", () => {
	/** Water's boiling point in Celsius. */
	const BOILING_C = 100;

	/** Water's boiling point in Fahrenheit. */
	const BOILING_F = 212;

	/** Body temperature in Celsius. */
	const BODY_C = 37;

	/** Body temperature in Fahrenheit, rounded. */
	const BODY_F = 99;

	// Given: a thermometer reading Celsius directly or Fahrenheit through a
	// conversion memo, and a display that shows the reading next to its unit
	const world = freshWorld();
	const celsius = signal({ realm: world, initial: BOILING_C });
	const unit = signal<"C" | "F">({ realm: world, initial: "C" });
	const fahrenheit = memo({
		realm: world,
		compute: () => Math.round((celsius.reader.get() * 9) / 5 + 32),
	});
	const reading = memo({
		realm: world,
		compute: () => {
			if (unit.reader.get() === "C") {
				return celsius.reader.get();
			}
			return fahrenheit.get();
		},
	});
	const shown = logEach({
		world,
		observe: () => `${reading.get()}°${unit.reader.get()}`,
	});

	// When: the unit switches to Fahrenheit, the temperature changes, and the
	// unit switches back
	unit.writer.set("F");
	celsius.writer.set(BODY_C);
	unit.writer.set("C");

	// Then: one line per change, each with a reading in the unit beside it
	assertEquals(
		shown,
		[`${BOILING_C}°C`, `${BOILING_F}°F`, `${BODY_F}°F`, `${BODY_C}°C`],
		"the display should never pair a reading with the wrong unit",
	);
});

Deno.test("a shared upstream computes once per change while its readers swap", () => {
	/** The base value under the shared memo. */
	const BASE = 1;

	/** The base value it changes to. */
	const NEXT_BASE = 2;

	/** How much more `viaB` adds to the shared value than `viaA`. */
	const B_OFFSET = 1;

	// Given: an expensive `shared` memo read through `viaA` or `viaB`, and two
	// effects that read opposite routes, picked by `flip`
	const world = freshWorld();
	const base = signal({ realm: world, initial: BASE });
	const shared = countedMemo({
		world,
		compute: () => base.reader.get() * 10,
	});
	const viaA = memo({ realm: world, compute: () => shared.reader.get() });
	const viaB = memo({
		realm: world,
		compute: () => shared.reader.get() + B_OFFSET,
	});
	const flip = signal({ realm: world, initial: false });
	const first = logEach({
		world,
		observe: () => (flip.reader.get() ? viaB.get() : viaA.get()),
	});
	const second = logEach({
		world,
		observe: () => (flip.reader.get() ? viaA.get() : viaB.get()),
	});
	const computedAtStart = shared.computes.count;

	// When: both readers swap routes
	flip.writer.set(true);

	// Then: each reader moved, and `shared` never computed again
	assertEquals(
		[first, second],
		[
			[BASE * 10, BASE * 10 + B_OFFSET],
			[BASE * 10 + B_OFFSET, BASE * 10],
		],
		"each reader should follow its new route",
	);

	assertEquals(
		[computedAtStart, shared.computes.count],
		[1, 1],
		"swapping readers should not recompute the shared upstream",
	);

	// When: the base changes
	base.writer.set(NEXT_BASE);

	// Then: `shared` computed once for both readers, and each ran once
	assertEquals(
		shared.computes.count,
		2,
		"one change should compute the shared upstream once",
	);

	assertEquals(
		[first.at(-1), second.at(-1), first.length, second.length],
		[NEXT_BASE * 10 + B_OFFSET, NEXT_BASE * 10, 3, 3],
		"each reader should run once with the new value",
	);
});

Deno.test("a memo nothing reads anymore stops computing until it is read", () => {
	/** The source's first value. */
	const FIRST = 1;

	/** The source's second value. */
	const SECOND = 2;

	/** The source's third value. */
	const THIRD = 3;

	// Given: a doubling memo read by an effect only while `show` holds
	const world = freshWorld();
	const source = signal({ realm: world, initial: FIRST });
	const doubled = countedMemo({
		world,
		compute: () => source.reader.get() * 2,
	});
	const show = signal({ realm: world, initial: true });
	logEach({
		world,
		observe: () => (show.reader.get() ? doubled.reader.get() : undefined),
	});

	// When: the effect stops reading the memo, and the source changes twice
	show.writer.set(false);
	source.writer.set(SECOND);
	source.writer.set(THIRD);

	// Then: the unread memo computed only its first value
	assertEquals(
		doubled.computes.count,
		1,
		"a memo with no reader should not recompute when its source changes",
	);

	// When: the memo is read again
	const value = doubled.reader.get();

	// Then: it computed once, for the latest source
	assertEquals(
		[value, doubled.computes.count],
		[THIRD * 2, 2],
		"the next read should recompute once with the latest source",
	);
});
