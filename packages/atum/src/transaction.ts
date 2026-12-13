/**
 * Internal: atum as a `@sekhmet/seshat` participant. A realm holds a
 * transaction context (its own, or one shared with other participants);
 * under an open transaction every change to the graph is undoable:
 *
 * - The realm itself enlists first in each transaction it changes: its
 *   rollback trims the queue and the deferred closes back to where the
 *   transaction found them, and its commit closes what the transaction
 *   stopped reading, then flushes.
 * - A write enlists its cell, a memo enlists its cache, version, colour
 *   and sources before a mark or a refresh changes them, and a marked
 *   effect enlists its colour and queued flag (in `graph.ts`, `memo.ts`,
 *   `edges.ts` and `effect.ts`).
 * - A subscription opened gets an undo entry that closes it; one closed
 *   waits for the commit.
 * - What no rollback can undo (detaching an effect that ended) waits for a
 *   settle hook, which runs once the outermost transaction settles either
 *   way.
 *
 * Undo entries restore directly; none writes through the graph. While one
 * runs, `isRollingBack` is true, and a change to the graph is direct.
 *
 * @module
 */

import { current, isRollingBack, type Transaction } from "@sekhmet/seshat";
import { type Flush, settle } from "./flush.ts";
import type { RealmState } from "./realm.ts";

/**
 * What a realm keeps for its open transactions. Mutable, and held only by
 * its realm.
 */
export interface Journal {
	/**
	 * Subscription closes deferred to the outermost commit, oldest first: a
	 * rollback must find the edges a tentative run stopped reading still
	 * open.
	 */
	readonly closes: (() => void)[];
}

/**
 * A new journal, with nothing deferred.
 *
 * @returns The journal
 */
export function journal(): Journal {
	return { closes: [] };
}

/**
 * Joins the innermost open transaction on the realm's context, if any,
 * enlisting the realm first, so its rollback runs after every other atum
 * undo entry of that transaction. A write calls it; while a transaction
 * rolls back it finds that transaction, and the enlist panics with
 * `seshat/WriteDuringRollback`.
 *
 * @param state The realm's state
 * @returns The transaction to enlist with, or `undefined` outside one
 */
export function join(state: RealmState): Transaction | undefined {
	const open = current(state.transactions);
	if (open.isNone()) return undefined;
	const tx = open.unwrap();
	tx.enlist({ key: state, participant: () => realmParticipant(state) });
	return tx;
}

/**
 * Joins as {@linkcode join} does, except while a transaction on the
 * realm's context rolls back: a change to the graph made then (closing an
 * edge, refreshing a memo) is direct, never registered.
 *
 * @param state The realm's state
 * @returns The transaction to enlist with, or `undefined`
 */
export function joinGraph(state: RealmState): Transaction | undefined {
	if (isRollingBack(state.transactions)) return undefined;
	return join(state);
}

/**
 * Runs `run` now outside any transaction, or once the outermost settles,
 * committed or rolled back: for what no rollback can undo. It works while
 * a transaction rolls back, too.
 *
 * @param options The realm's state, and the work
 */
export function whenSettled({
	state,
	run,
}: {
	readonly state: RealmState;
	readonly run: () => void;
}): void {
	const open = current(state.transactions);
	if (open.isNone()) {
		run();
		return;
	}
	open.unwrap().onSettle(run);
}

/**
 * Runs `run` as part of the open transaction, if any; outside one, holds
 * the flush until it returns, then settles. Cheaper than a transaction of
 * its own: nothing is snapshotted, since nothing outside a transaction can
 * roll back.
 *
 * @param options The realm's state, and the work, which must not throw
 */
export function hold({
	state,
	run,
}: {
	readonly state: RealmState;
	readonly run: () => void;
}): void {
	if (current(state.transactions).isSome()) {
		run();
		return;
	}
	state.flush.holds++;
	try {
		run();
	} finally {
		state.flush.holds--;
	}
	settleRealm(state);
}

/**
 * Settles the realm outside any transaction: flushes, or schedules the
 * flush.
 *
 * @param state The realm's state
 */
export function settleRealm(state: RealmState): void {
	settle({ flush: state.flush, postpone: () => postpone(state) });
}

/**
 * The realm's participant in one transaction: a snapshot of how long its
 * queue and deferred closes were.
 */
function realmParticipant(state: RealmState): {
	readonly rollback: () => void;
	readonly commit: () => void;
} {
	const queued = state.flush.queue.length;
	const deferred = state.journal.closes.length;
	return {
		rollback: () => {
			trim({ flush: state.flush, length: queued });
			state.journal.closes.length = deferred;
			// Work queued before the transaction (a flush it postponed) still needs one
			if (state.flush.queue.length > 0) {
				whenSettled({ state, run: () => settleRealm(state) });
			}
		},
		commit: () => {
			for (const close of state.journal.closes.splice(0)) close();
			settleRealm(state);
		},
	};
}

/** Drops the work queued since the queue was `length` long. */
function trim({
	flush,
	length,
}: {
	readonly flush: Flush;
	readonly length: number;
}): void {
	flush.queue.length = Math.min(flush.queue.length, length);
}

/**
 * Whether a deferred flush must wait: a transaction is open, so the realm
 * joins it, and its commit flushes.
 */
function postpone(state: RealmState): boolean {
	return join(state) !== undefined;
}
