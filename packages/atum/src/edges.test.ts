/**
 * The source map: an edge is a nun subscription, so a cell's observer count
 * is how many computations read it now. A switched branch closes the edge
 * it stopped reading, a new edge opens before an old one closes, a memo
 * whose last reader goes away detaches with its cache, and an effect that
 * ends its own owner mid-run closes the edges that run opened.
 */

import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";
import type { Cell } from "./cell.ts";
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

Deno.test("a branch that switches closes the edge to the source it stopped reading", () => {
	// Given: an effect reading `left` while `useLeft` holds, else `right`
	const { world: w, state } = world();
	const useLeft = signalCell({ state, initial: true, equals: Object.is });
	const left = numberCell({ state, initial: 0 });
	const right = numberCell({ state, initial: 0 });
	const { lifetime } = root({
		realm: w,
		run: () => {
			return effect({
				realm: w,
				run: () => void (read(useLeft) ? read(left) : read(right)),
			});
		},
	});
	const before = [observers(left), observers(right)];

	// When: the branch switches
	write({ cell: useLeft, value: false });

	// Then: `left` lost its only edge and `right` gained one
	assertEquals(before, [1, 0], "the effect should start reading only left");

	assertEquals(
		[observers(left), observers(right)],
		[0, 1],
		"the switched branch should close left's edge and open right's",
	);

	lifetime.end();
});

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

Deno.test("a memo whose last reader goes away detaches and keeps its cache", () => {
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
	const attached = [observers(doubled), observers(base)];

	// When: the effect goes away and the memo is peeked
	lifetime.end();
	const detached = [observers(doubled), observers(base)];
	const value = peek(doubled);

	// Then: every edge closed, and the peek served the cache
	assertEquals(attached, [1, 1], "the effect and the memo should hold edges");

	assertEquals(detached, [0, 0], "both edges should close with the effect");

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
