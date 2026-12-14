/**
 * `eagerMemo`: a derived value kept warm, recomputed at each flush after a
 * change, whether or not anything reads it, for as long as its owner lives.
 *
 * @module
 */

import type { Option } from "@sekhmet/enum/option";
import { expectReady } from "@sekhmet/enum/poll/mini";
import type { Lifetime } from "@sekhmet/lifetime";
import { poll } from "@sekhmet/vow/mini";
import type { MemoCell } from "./cell.ts";
import { attach, release } from "./edges.ts";
import { enqueue, type OwnerWork, type QueuedWork } from "./flush.ts";
import { peek, read, rearm, refreshMemo } from "./graph.ts";
import { unowned } from "./issues.ts";
import { type MemoOptions, memoCell } from "./memo.ts";
import { type RealmState, stateOf } from "./realm.ts";
import { type Equals, metaOf, type SignalReader } from "./signal.ts";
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
 *   recompute to an equal value keeps the old version, a compute that
 *   throws at a flush is cached as a panic, reported once and rethrown by
 *   every read, and it hands out a `SignalReader`.
 * - **Owned.** Its owner's end disposes it: it stops recomputing, and from
 *   then on it is a lazy memo, detached once nothing reads it, its cache
 *   kept. Made in an effect's run, it is replaced by that effect's next run:
 *   while that owner is queued, its own queued refresh waits for the owner
 *   to run first, so that refresh never runs on the change that replaces
 *   it. A reader that pulls it first still recomputes it.
 * - **Transactions.** A write inside a transaction marks it, and it
 *   recomputes when the outermost commits; a rollback recomputes nothing.
 *   Made inside a transaction that rolls back, it is disposed.
 *
 * @template T The type of the value
 * @param options The realm, the compute, the equality, and an optional
 *   label for its node in the event graph
 * @returns The memo's reader, read like a signal's, and frozen as one is
 * @throws {Panic} `atum/Unowned` with no owner (as inside a memo's
 *   compute), or the panic its first compute settled, cached and reported
 *   once (a panic holding what the compute threw, or an atum issue such as
 *   `atum/CircularMemo`), which disposes it; on a read, as `memo`'s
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
	const { cell } = eagerMemoCell({
		state: stateOf(realm),
		compute,
		equals,
		label,
	});
	return freeze({
		get: () => read(cell),
		peek: () => peek(cell),
		meta: metaOf(cell),
	});
}

/** What {@linkcode eagerMemoCell} builds: the cell, and its queued work. */
export interface EagerMemoParts<T> {
	/** The memo's cell, pinned while its owner lives. */
	readonly cell: MemoCell<T>;
	/** The refresh it queues at a flush; its `owner` is cleared on disposal. */
	readonly work: QueuedWork;
}

/**
 * Internal: builds an eager memo's cell and work, computes it once, and
 * ties it to the owner now. Tests use it to see that disposal lets go of
 * the owner.
 *
 * @template T The type of the value
 * @param options The realm's state, the compute, the equality, and its
 *   node's label
 * @returns The cell, and its work
 */
export function eagerMemoCell<T>({
	state,
	compute,
	equals,
	label,
}: {
	readonly state: RealmState;
	readonly compute: (previous: Option<T>) => T;
	readonly equals: Equals<T>;
	readonly label?: string | undefined;
}): EagerMemoParts<T> {
	const { owner: parent, ownerWork } = state.frame;
	if (parent === undefined) unowned();
	let queued = false;
	// Cleared on disposal, so a reader kept after its owner holds no owner alive
	let owner: OwnerWork | undefined = ownerWork;
	let disown: (() => void) | undefined = ownerWork?.adopt();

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
		// A compute's panic is cached, reported once; this boundary only meets a hook's throw
		run: () => {
			queued = false;
			if (!cell.pinned) return;
			expectReady(
				poll(state.panics.catchUnwind(() => void refreshMemo(cell))),
				"a synchronous refresh settles at once",
			);
		},
		drop: () => {
			queued = false;
			rearm(cell.computation);
		},
		get owner(): OwnerWork | undefined {
			return owner;
		},
		isQueued: () => queued,
	};

	cell.pinned = true;
	attach(cell.computation);
	ownedBy({
		state,
		parent,
		// Disposal can't be undone: inside a transaction its edges close once the outermost settles
		dispose: () => {
			cell.pinned = false;
			owner = undefined;
			disown?.();
			disown = undefined;
			whenSettled({ state, run: () => release(cell) });
		},
		first: () => void peek(cell),
	});
	return { cell, work };
}

/**
 * Gives an eager memo a child lifetime of `parent`, and runs its first
 * compute. Kept apart so the lifetime lives in this scope alone: the
 * memo's own closures never hold it, or through it the owner, once the
 * memo is disposed.
 */
function ownedBy({
	state,
	parent,
	dispose,
	first,
}: {
	readonly state: RealmState;
	readonly parent: Lifetime;
	readonly dispose: () => void;
	readonly first: () => void;
}): void {
	const lifetime: Lifetime = parent.child({ value: undefined });
	lifetime.ending.whenDispatched(() => void dispose());
	// Made inside a transaction that rolls back, it was never made
	joinGraph(state)?.onRollback(() => void lifetime.end());
	let computed = false;
	try {
		first();
		computed = true;
	} finally {
		// A first compute that throws leaves nothing pinned behind it
		if (!computed) lifetime.end();
	}
}
