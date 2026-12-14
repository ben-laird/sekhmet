/**
 * `eagerMemo`: a derived value kept warm, recomputed at each flush after a
 * change, whether or not anything reads it, for as long as its owner lives.
 *
 * @module
 */

import { expectReady } from "@sekhmet/enum/poll/mini";
import type { Lifetime } from "@sekhmet/lifetime";
import { poll } from "@sekhmet/vow/mini";
import { attach, release } from "./edges.ts";
import { enqueue, type QueuedWork } from "./flush.ts";
import { peek, read, rearm } from "./graph.ts";
import { unowned } from "./issues.ts";
import { type MemoOptions, memoCell } from "./memo.ts";
import { stateOf } from "./realm.ts";
import { metaOf, type SignalReader } from "./signal.ts";
import { joinGraph, whenSettled } from "./transaction.ts";

// Read once at load, so a later patch can't skip the freeze (access tiers, rule 7)
const { freeze } = Object;

/**
 * Makes an eager memo, owned by the owner now (a `root`'s run, or an
 * effect's run): a derived value computed at once, and again at each flush
 * after one of its sources changed, even with nothing reading it, so a
 * read finds it warm.
 *
 * - **Attached while owned.** It subscribes to its sources from creation,
 *   and keeps them while its owner lives, whoever reads it: its node's
 *   sources each count it as a listener.
 * - **Like a memo otherwise.** A read is up to date and tracked, a
 *   recompute to an equal value keeps the old version, and it hands out a
 *   `SignalReader`.
 * - **Owned.** Its owner's end disposes it: it stops recomputing, and from
 *   then on it is a lazy memo, detached once nothing reads it, its cache
 *   kept. Made in an effect's run, it is replaced by that effect's next run,
 *   which runs first when one change reaches both.
 * - **Transactions.** A write inside a transaction marks it, and it
 *   recomputes when the outermost commits; a rollback recomputes nothing.
 *   Made inside a transaction that rolls back, it is disposed.
 *
 * @template T The type of the value
 * @param options The realm, the compute, the equality, and an optional
 *   label for its node in the event graph
 * @returns The memo's reader, read like a signal's, and frozen as one is
 * @throws {Panic} `atum/Unowned` with no owner (as inside a memo's
 *   compute), or whatever its first compute threw; on a read, as `memo`'s
 *
 * @example
 * ```ts
 * import { eagerMemo, realm, root, signal } from "@sekhmet/atum";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { assertEquals } from "@std/assert";
 *
 * const world = realm({ panics: definePanicRuntime() });
 * const width = signal({ realm: world, initial: 3 });
 * let computed = 0;
 * const { value: area } = root({
 * 	realm: world,
 * 	run: () => {
 * 		return eagerMemo({
 * 			realm: world,
 * 			compute: () => {
 * 				computed++;
 * 				return width.reader.get() ** 2;
 * 			},
 * 		});
 * 	},
 * });
 *
 * width.writer.set(4);
 * assertEquals(computed, 2, "it should recompute with nothing reading it");
 * assertEquals(area.peek(), 16);
 * ```
 */
export function eagerMemo<T>({
	realm,
	compute,
	equals = Object.is,
	label,
}: MemoOptions<T>): SignalReader<T> {
	const state = stateOf(realm);
	const { owner, ownerWork } = state.frame;
	if (owner === undefined) unowned();
	let queued = false;

	const cell = memoCell({
		state,
		compute,
		equals,
		label,
		// Queued once until the flush refreshes it, while its owner lives
		heard: () => {
			if (!cell.pinned || queued) return;
			joinGraph(state)?.enlist({ key: work, participant: marked });
			queued = true;
			enqueue({ flush: state.flush, work });
		},
	});

	// Its participant in a transaction that marks it: puts back its queued flag
	const marked = (): { readonly rollback: () => void } => {
		const wasQueued = queued;
		return {
			rollback: () => {
				queued = wasQueued;
			},
		};
	};

	const work: QueuedWork = {
		// A throw is reported by the realm's boundary; a read meets it again
		run: () => {
			queued = false;
			if (!cell.pinned) return;
			expectReady(
				poll(state.panics.catchUnwind(() => void peek(cell))),
				"a synchronous refresh settles at once",
			);
		},
		drop: () => {
			queued = false;
			rearm(cell.computation);
		},
		owner: ownerWork,
		isQueued: () => queued,
	};

	const lifetime: Lifetime = owner.child({ value: undefined });
	// Disposal can't be undone: inside a transaction its edges close once the outermost settles
	lifetime.ending.whenDispatched(() => {
		cell.pinned = false;
		whenSettled({ state, run: () => release(cell) });
	});
	// Made inside a transaction that rolls back, it was never made
	joinGraph(state)?.onRollback(() => void lifetime.end());

	cell.pinned = true;
	attach(cell.computation);
	let computed = false;
	try {
		peek(cell);
		computed = true;
	} finally {
		// A first compute that throws leaves nothing pinned behind it
		if (!computed) lifetime.end();
	}
	return freeze({
		get: () => read(cell),
		peek: () => peek(cell),
		meta: metaOf(cell),
	});
}
