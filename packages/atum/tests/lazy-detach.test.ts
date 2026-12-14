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
