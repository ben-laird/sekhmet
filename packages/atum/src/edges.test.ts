/**
 * The source map: an edge is a nun subscription, so a cell's observer count
 * is how many computations read it now. A new edge opens before an old one
 * closes, a detached memo serves its cache, and an effect that ends its own
 * owner mid-run closes the edges that run opened. A pinned memo (an eager
 * one) neither detaches nor attaches twice as readers come and go. A
 * switched branch, a detaching and restarting memo and an eager memo are
 * counted in the public scenarios, through each reader's `meta.node()`
 * (`tests/dynamic-dependencies.test.ts`, `tests/shopping-cart.test.ts`,
 * `tests/lazy-detach.test.ts`).
 */

import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";
import type { Cell } from "./cell.ts";
import { attach, release } from "./edges.ts";
import { effect } from "./effect.ts";
import { peek, read, write } from "./graph.ts";
import { memoCell } from "./memo.ts";
import { type Realm, type RealmState, realm, stateOf } from "./realm.ts";
import { root } from "./scope.ts";
import { signalCell } from "./signal.ts";

/** A fresh realm, and the state its cells are built in. */
function world(): { readonly world: Realm; readonly state: RealmState } {
	const made = realm({ panics: definePanicRuntime() });
	return { world: made, state: stateOf(made) };
}

/** How many computations hold an edge to `cell` now. */
function observers(cell: Cell): number {
	return cell.marks.receiver.meta.audience().observers();
}

/** A numeric signal cell starting at `initial`. */
function numberCell({
	state,
	initial,
}: {
	readonly state: RealmState;
	readonly initial: number;
}): ReturnType<typeof signalCell<number>> {
	return signalCell({ state, initial, equals: Object.is });
}

Deno.test("a shared lazy upstream stays attached while its readers swap", () => {
	// Given: `shared`, a lazy memo read through `viaA` or `viaB`, picked by `useA`
	const { world: w, state } = world();
	const base = numberCell({ state, initial: 1 });
	const computed = { count: 0 };
	const shared = memoCell<number>({
		state,
		compute: () => {
			computed.count++;
			return read(base) * 10;
		},
		equals: Object.is,
	});
	const viaA = memoCell<number>({
		state,
		compute: () => read(shared) + 1,
		equals: Object.is,
	});
	const viaB = memoCell<number>({
		state,
		compute: () => read(shared) + 2,
		equals: Object.is,
	});
	const useA = signalCell({ state, initial: true, equals: Object.is });
	const { lifetime } = root({
		realm: w,
		run: () => {
			return effect({
				realm: w,
				run: () => void (read(useA) ? read(viaA) : read(viaB)),
			});
		},
	});
	const departures: number[] = [];
	const presence = shared.marks.receiver.meta
		.audience()
		.presence()
		.subscribe((signal) => {
			if (signal.isNext()) {
				signal
					.unwrap()
					.left()
					.map(({ count }) => departures.push(count));
			}
		});
	// {}

	// When: the effect swaps from viaA to viaB
	write({ cell: useA, value: false });

	// Then: viaB subscribed before viaA closed, so `shared` never lost its last reader
	assertEquals(
		departures,
		[1],
		"shared should drop from two readers to one, never to zero",
	);

	assertEquals(
		[observers(viaA), observers(viaB), observers(base)],
		[0, 1, 1],
		"viaA should detach while shared stays subscribed to base",
	);

	assertEquals(computed.count, 1, "shared should never recompute");

	presence.close();
	lifetime.end();
});

Deno.test("a memo whose last reader goes away serves its cache", () => {
	/** The signal's value under the memo that doubles it. */
	const BASE = 2;

	// Given: a memo over a signal, read by an effect
	const { world: w, state } = world();
	const base = numberCell({ state, initial: BASE });
	const computed = { count: 0 };
	const doubled = memoCell<number>({
		state,
		compute: () => {
			computed.count++;
			return read(base) * 2;
		},
		equals: Object.is,
	});
	const { lifetime } = root({
		realm: w,
		run: () => effect({ realm: w, run: () => void read(doubled) }),
	});

	// When: the effect goes away and the memo is peeked
	lifetime.end();
	const value = peek(doubled);

	// Then: the peek served the cache
	assertEquals(
		[value, computed.count],
		[BASE * 2, 1],
		"the detached memo should serve its cache without recomputing",
	);
});

Deno.test("an effect that ends its own owner mid-run closes the edges that run opened", () => {
	// Given: an effect that, once `phase` is 1, reads `other` and ends its root
	const { world: w, state } = world();
	const phase = numberCell({ state, initial: 0 });
	const other = numberCell({ state, initial: 0 });
	root({
		realm: w,
		run: (owner) => {
			effect({
				realm: w,
				run: () => {
					if (read(phase) !== 1) return;
					read(other);
					owner.end();
				},
			});
		},
	});

	// When: `phase` becomes 1
	write({ cell: phase, value: 1 });

	// Then: the edge opened in the ending run closed too
	assertEquals(
		[observers(phase), observers(other)],
		[0, 0],
		"a disposed effect should hold no edge, old or new",
	);
});

Deno.test("release detaches an unobserved memo, but not a pinned one", () => {
	// Given: two attached memos over one signal, observed by nobody, one pinned
	const { state } = world();
	const base = numberCell({ state, initial: 1 });
	const lazy = memoCell<number>({
		state,
		compute: () => read(base),
		equals: Object.is,
	});
	const pinned = memoCell<number>({
		state,
		compute: () => read(base),
		equals: Object.is,
	});
	pinned.pinned = true;
	for (const cell of [lazy, pinned]) {
		attach(cell.computation);
		peek(cell);
	}
	const before = observers(base);

	// When: both are released
	release(lazy);
	release(pinned);

	// Then: the lazy one let go, Clean at the write clock, and the pinned one held on
	assertEquals(before, 2, "both should listen to the signal once attached");

	assertEquals(observers(base), 1, "only the pinned memo should still listen");

	assertEquals(
		[lazy.computation.attached, lazy.validatedAt],
		[false, state.writes],
		"a Clean memo should detach at the write clock, so a read skips the pull",
	);

	assertEquals(pinned.computation.attached, true, "a pin should keep it");
});

Deno.test("a reader arriving at a pinned memo doesn't attach it twice", () => {
	// Given: a pinned, attached memo with no observer
	const { world: w, state } = world();
	const base = numberCell({ state, initial: 1 });
	const pinned = memoCell<number>({
		state,
		compute: () => read(base),
		equals: Object.is,
	});
	pinned.pinned = true;
	attach(pinned.computation);
	peek(pinned);

	// When: an effect reads it, then is disposed
	const reader = root({
		realm: w,
		run: () => effect({ realm: w, run: () => void read(pinned) }),
	});
	const whileRead = [observers(base), observers(pinned)];
	reader.lifetime.end();

	// Then: its signal kept one edge throughout
	assertEquals(whileRead, [1, 1], "the reader should not resubscribe it");

	assertEquals(
		[observers(base), observers(pinned)],
		[1, 0],
		"the reader leaving should not detach a pinned memo",
	);
});
