/**
 * Laziness, counted. Each computation reading a cell is one of its node's
 * `meta.node().listeners()` in nun's event graph, so the counts show what a
 * memo does: it listens to its source only while something observes it,
 * detaches when its last observer leaves (keeping its cache), pulls without
 * listening while detached, and attaches again on the next tracked read.
 * An eager memo never detaches while its owner lives, and keeps a lazy memo
 * it reads attached with it.
 *
 * Exercises `@sekhmet/atum`'s `realm`, `signal`, `memo`, `eagerMemo`,
 * `effect` and `root`.
 */

import {
	eagerMemo,
	effect,
	memo,
	type Realm,
	realm,
	root,
	type SignalPair,
	type SignalReader,
	signal,
} from "@sekhmet/atum";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

/** The price every scenario starts at. */
const PRICE = 10;

/** The price it changes to. */
const NEW_PRICE = 12;

/** How many computations read a cell now: its node's listeners in nun's graph. */
function listening(reader: SignalReader<unknown>): number {
	return reader.meta.node().listeners().length;
}

/** A price, and a memo doubling it that counts its computes. */
function doubledPrice(world: Realm): {
	readonly price: SignalPair<number>;
	readonly doubled: SignalReader<number>;
	readonly computes: { count: number };
} {
	const price = signal({ realm: world, initial: PRICE, label: "price" });
	const computes = { count: 0 };
	const doubled = memo({
		realm: world,
		label: "doubled",
		compute: () => {
			computes.count++;
			return price.reader.get() * 2;
		},
	});
	return { price, doubled, computes };
}

/** Makes an effect reading `reader`, in a root of its own, and returns that root's lifetime. */
function observe({
	world,
	reader,
	seen,
}: {
	readonly world: Realm;
	readonly reader: SignalReader<number>;
	readonly seen: number[];
}): { end(): void } {
	return root({
		realm: world,
		run: () =>
			effect({ realm: world, run: () => void seen.push(reader.get()) }),
	}).lifetime;
}

Deno.test("a memo detaches when its last observer leaves, and attaches on the next tracked read", () => {
	// Given: a doubled price observed by one effect
	const world = realm({ panics: definePanicRuntime() });
	const { price, doubled, computes } = doubledPrice(world);
	const seen: number[] = [];
	const first = observe({ world, reader: doubled, seen });
	const observed = [listening(price.reader), listening(doubled)];

	// When: the observer leaves, the price changes, it is read untracked, then observed again
	first.end();
	const detached = [listening(price.reader), listening(doubled)];
	price.writer.set(NEW_PRICE);
	const pulled = doubled.get();
	const whileDetached = listening(price.reader);
	observe({ world, reader: doubled, seen });
	const reattached = [listening(price.reader), listening(doubled)];

	// Then: the counts follow the observers, and the cache spared a compute on restart
	assertEquals(
		observed,
		[1, 1],
		"an observed memo should listen to its source",
	);

	assertEquals(detached, [0, 0], "its last observer leaving should detach it");

	assertEquals(pulled, NEW_PRICE * 2, "a detached read should still be fresh");

	assertEquals(whileDetached, 0, "a detached read should pull, not listen");

	assertEquals(reattached, [1, 1], "a tracked read should attach it again");

	assertEquals(
		computes.count,
		2,
		"it should compute once per price: the restart revalidated its cache",
	);

	assertEquals(seen, [PRICE * 2, NEW_PRICE * 2], "each observer saw its value");
});

Deno.test("a memo stays attached while any observer is left", () => {
	// Given: a doubled price observed by two effects
	const world = realm({ panics: definePanicRuntime() });
	const { price, doubled } = doubledPrice(world);
	const seen: number[] = [];
	const first = observe({ world, reader: doubled, seen });
	observe({ world, reader: doubled, seen });

	// When: one observer leaves, and the price changes
	first.end();
	const counts = [listening(price.reader), listening(doubled)];
	price.writer.set(NEW_PRICE);

	// Then: it kept listening for the other, which heard the change
	assertEquals(counts, [1, 1], "one observer left should keep it attached");

	assertEquals(
		seen,
		[PRICE * 2, PRICE * 2, NEW_PRICE * 2],
		"the observer left should hear the change",
	);
});

Deno.test("an eager memo never detaches while owned, and keeps the lazy memo it reads attached", () => {
	// Given: a lazy doubled price, and an eager total over it, owned by a root
	const world = realm({ panics: definePanicRuntime() });
	const { price, doubled } = doubledPrice(world);
	const owner = root({
		realm: world,
		run: () => {
			return eagerMemo({
				realm: world,
				label: "total",
				compute: () => doubled.get() + 1,
			});
		},
	});
	const total = owner.value;
	const seen: number[] = [];

	// When: an effect observes the total and leaves, then the owner ends
	observe({ world, reader: total, seen }).end();
	const afterObserver = [
		listening(price.reader),
		listening(doubled),
		listening(total),
	];
	owner.lifetime.end();
	const afterOwner = [listening(price.reader), listening(doubled)];

	// Then: the eager memo held the chain attached until its owner ended
	assertEquals(
		afterObserver,
		[1, 1, 0],
		"the eager memo should keep listening, and hold its lazy source attached",
	);

	assertEquals(afterOwner, [0, 0], "its owner's end should detach the chain");

	assertEquals(seen, [PRICE * 2 + 1], "the observer saw the warm total");
});

/** A realm whose panic hook keeps the cycles' reports off the console. */
function quietRealm(): Realm {
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	return realm({ panics });
}

/** A memo that reads a source and itself, through a box filled once it exists. */
function selfLoop(world: Realm): {
	readonly source: SignalPair<number>;
	readonly loop: SignalReader<number>;
} {
	const source = signal({ realm: world, initial: PRICE, label: "source" });
	const box: { loop?: SignalReader<number> } = {};
	const loop = memo({
		realm: world,
		label: "loop",
		compute: () => source.reader.get() + (box.loop?.get() ?? 0),
	});
	box.loop = loop;
	return { source, loop };
}

/** Makes an effect that reads `reader` and catches its panic, in a root of its own. */
function observeCaught({
	world,
	reader,
}: {
	readonly world: Realm;
	readonly reader: SignalReader<unknown>;
}): { end(): void } {
	return root({
		realm: world,
		run: () => {
			return effect({
				realm: world,
				run: () => {
					try {
						reader.get();
					} catch {
						// The cycle's atum/CircularMemo, reported once by the realm
					}
				},
			});
		},
	}).lifetime;
}

Deno.test("a memo that reads itself detaches when its last observer leaves", () => {
	// Given: a memo in a cycle with itself, observed by one effect
	const world = quietRealm();
	const { source, loop } = selfLoop(world);
	const observer = observeCaught({ world, reader: loop });
	const observed = [listening(source.reader), listening(loop)];

	// When: the observer leaves
	observer.end();

	// Then: its edge to itself didn't keep it attached
	assertEquals(
		observed,
		[1, 2],
		"the observed loop should listen to its source, and to itself beside the effect",
	);

	assertEquals(
		[listening(source.reader), listening(loop)],
		[0, 0],
		"its last observer leaving should detach the loop",
	);
});

Deno.test("two memos in a cycle detach when their last observer leaves", () => {
	// Given: `a` reads a source and `b`, `b` reads `a`, and an effect observes `a`
	const world = quietRealm();
	const source = signal({ realm: world, initial: PRICE, label: "source" });
	const box: { b?: SignalReader<number> } = {};
	const a = memo({
		realm: world,
		label: "a",
		compute: () => source.reader.get() + (box.b?.get() ?? 0),
	});
	const b = memo({ realm: world, label: "b", compute: () => a.get() });
	box.b = b;
	const observer = observeCaught({ world, reader: a });
	const observed = [listening(source.reader), listening(a), listening(b)];

	// When: the observer leaves
	observer.end();

	// Then: the cycle's edges to each other didn't keep it attached
	assertEquals(
		observed,
		[1, 2, 1],
		"the observed cycle should listen to its source and to each other",
	);

	assertEquals(
		[listening(source.reader), listening(a), listening(b)],
		[0, 0, 0],
		"its last observer leaving should detach the whole cycle",
	);
});

Deno.test("a cycle stays attached while an observer outside it is left", () => {
	// Given: a memo in a cycle with itself, observed by two effects
	const world = quietRealm();
	const { source, loop } = selfLoop(world);
	const first = observeCaught({ world, reader: loop });
	observeCaught({ world, reader: loop });

	// When: one observer leaves
	first.end();

	// Then: the other still holds it
	assertEquals(
		[listening(source.reader), listening(loop)],
		[1, 2],
		"one observer left should keep the loop attached",
	);
});

Deno.test("an eager memo in a cycle through a lazy one detaches the cycle once its owner ends", () => {
	// Given: an eager memo reading a lazy one, which reads it back once `closed` is set
	const world = quietRealm();
	const closed = signal({ realm: world, initial: false, label: "closed" });
	const box: { eager?: SignalReader<number> } = {};
	const lazy = memo({
		realm: world,
		label: "lazy",
		compute: () => (closed.reader.get() ? (box.eager?.get() ?? 0) : 0) + 1,
	});
	const owner = root({
		realm: world,
		run: () => {
			return eagerMemo({
				realm: world,
				label: "eager",
				compute: () => lazy.get(),
			});
		},
	});
	box.eager = owner.value;
	closed.writer.set(true);
	const owned = [
		listening(closed.reader),
		listening(lazy),
		listening(owner.value),
	];

	// When: the owner ends
	owner.lifetime.end();

	// Then: the lazy memo's edge back to the eager one didn't keep either attached
	assertEquals(
		owned,
		[1, 1, 1],
		"the owned cycle should listen to its source and to each other",
	);

	assertEquals(
		[listening(closed.reader), listening(lazy), listening(owner.value)],
		[0, 0, 0],
		"the owner's end should detach the whole cycle",
	);
});
