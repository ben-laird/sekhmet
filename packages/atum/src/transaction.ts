/**
 * Internal: atum as a `@sekhmet/seshat` participant. A realm holds a
 * transaction context (its own, or one shared with other participants);
 * under an open transaction every change to the graph is undoable:
 *
 * - The realm itself enlists first in each transaction it changes: its
 *   rollback trims the queue and the deferred closes back to where the
 *   transaction found them, and its commit closes what the transaction
 *   stopped reading, then flushes.
 * - A write enlists its cell, a memo marked or refreshed enlists its
 *   cache, version, colour and sources, and a marked effect enlists its
 *   colour and queued flag (in `graph.ts`, `edges.ts` and `effect.ts`).
 * - A subscription opened gets an undo entry that closes it; one closed
 *   waits for the commit.
 *
 * Undo entries restore directly; none writes through the graph.
 *
 * @module
 */

import { current, type Transaction } from "@sekhmet/seshat";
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
	/**
	 * Detaches computations that ended inside a transaction. Their closes
	 * can't be undone, so they wait until the outermost transaction settles
	 * either way, or the realm's next write outside one.
	 */
	readonly ended: (() => void)[];
	/** Whether atum is running one of its own undo entries. */
	restoring: boolean;
}

/**
 * A new journal, with nothing deferred.
 *
 * @returns The journal
 */
export function journal(): Journal {
	return { closes: [], ended: [], restoring: false };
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
 * Joins as {@linkcode join} does, except while atum runs its own undo
 * entries: a change to the graph made then (closing an edge, detaching a
 * computation) is direct, never registered.
 *
 * @param state The realm's state
 * @returns The transaction to enlist with, or `undefined`
 */
export function joinGraph(state: RealmState): Transaction | undefined {
	if (state.journal.restoring) return undefined;
	return join(state);
}

/**
 * Runs `run` as one of atum's own undo entries: changes to the graph it
 * makes are direct.
 *
 * @param options The realm's state, and the restore
 */
export function restoring({
	state,
	run,
}: {
	readonly state: RealmState;
	readonly run: () => void;
}): void {
	const was = state.journal.restoring;
	state.journal.restoring = true;
	try {
		run();
	} finally {
		state.journal.restoring = was;
	}
}

/**
 * Settles the realm outside any transaction: detaches the computations
 * that ended inside one, then flushes, or schedules the flush.
 *
 * @param state The realm's state
 */
export function settleRealm(state: RealmState): void {
	detachEnded(state);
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
			// Only the outermost has no level left whose snapshots a detach could stale
			const rollingBack = current(state.transactions);
			if (rollingBack.isSomeAnd((tx) => tx.depth() === 0)) {
				restoring({ state, run: () => detachEnded(state) });
				// Work queued before the transaction (a deferred flush it postponed) needs another
				if (state.flush.scheduleFlush !== undefined) {
					settle({ flush: state.flush, postpone: () => postpone(state) });
				}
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

/** Detaches every computation that ended inside a transaction. */
function detachEnded(state: RealmState): void {
	for (const detach of state.journal.ended.splice(0)) detach();
}

/**
 * Whether a deferred flush must wait: a transaction is open, so the realm
 * joins it, and its commit flushes.
 */
function postpone(state: RealmState): boolean {
	return join(state) !== undefined;
}
