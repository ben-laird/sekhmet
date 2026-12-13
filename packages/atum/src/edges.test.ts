/**
 * The source map: an edge is a nun subscription, so a cell's observer count
 * is how many computations read it now. An effect that ends its own owner
 * mid-run closes the edges that run opened.
 */

import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";
import type { Cell } from "./cell.ts";
import { effect } from "./effect.ts";
import { read, write } from "./graph.ts";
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
