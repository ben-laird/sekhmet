/**
 * Internal: the flush. The effects a write marks wait in the realm's queue
 * until the write's transaction commits, or, for a write made outside any
 * transaction, until the write returns; then one flush runs them, pass by
 * pass, until the queue is empty.
 *
 * Owners run first: before a piece of work runs, every queued owner above
 * it runs, top-down, whether queued in the same pass or marked by an effect
 * earlier in that pass, so a work's own run never comes before the re-run
 * of an owner that is about to replace (and dispose) it.
 *
 * This module knows nothing of transactions: `src/transaction.ts` decides
 * when to {@linkcode settle}, and the graph only {@linkcode enqueue}s.
 *
 * @module
 */

import { issue } from "@sekhmet/issue/issue/mini/core";
import { raiseToPanic } from "@sekhmet/issue/issue/mini/raise";

/**
 * How many passes one flush may take. An effect that writes what it reads
 * queues itself again; past this many passes the flush is a runaway loop.
 */
export const FLUSH_PASS_LIMIT = 100;

/**
 * Work an effect (or an eager memo) queued: run it at the flush, or drop it
 * at a runaway.
 */
export interface QueuedWork {
	/**
	 * Validates the effect and runs it if a source changed. Never throws; it
	 * does nothing once the effect ended.
	 */
	readonly run: () => void;
	/** Forgets the mark, so a later change queues the effect again. */
	readonly drop: () => void;
	/**
	 * The work of the effect whose run made this one, which disposes it on
	 * its next run; `undefined` under a `root`, and once this one ended.
	 */
	readonly owner: OwnerWork | undefined;
	/** Whether it is queued now, waiting for a pass to run it. */
	readonly isQueued: () => boolean;
}

/** An effect's work, which can own the works made in its run. */
export interface OwnerWork extends QueuedWork {
	/**
	 * Counts one more live work this one owns, until the returned function
	 * is called (once; later calls do nothing).
	 *
	 * @returns What stops counting it
	 */
	readonly adopt: () => () => void;
}

/**
 * An owner's queued flag and its count of live works it owns, which keep
 * the flush's {@linkcode Flush.queuedOwners} in step: an owner counts there
 * while it is queued and owns something.
 */
export interface OwnerQueue {
	/** Whether it is queued now. */
	readonly isQueued: () => boolean;
	/**
	 * Sets the queued flag.
	 *
	 * @param queued Whether it is queued now
	 */
	readonly setQueued: (queued: boolean) => void;
	/** As {@linkcode OwnerWork.adopt}. */
	readonly adopt: () => () => void;
}

/**
 * A new owner's queue state, not queued and owning nothing.
 *
 * @param flush The flush whose count of queued owners it keeps in step
 * @returns The owner's queue state
 */
export function ownerQueue(flush: Flush): OwnerQueue {
	let queued = false;
	let owned = 0;
	const change = (step: () => void): void => {
		const before = queued && owned > 0;
		step();
		const after = queued && owned > 0;
		if (before !== after) flush.queuedOwners += after ? 1 : -1;
	};
	return {
		isQueued: () => queued,
		setQueued: (next) => {
			change(() => {
				queued = next;
			});
		},
		adopt: () => {
			change(() => {
				owned++;
			});
			let counted = true;
			return () => {
				if (!counted) return;
				counted = false;
				change(() => {
					owned--;
				});
			};
		},
	};
}

/** The facts of an `atum/RunawayFlush` issue. */
export interface RunawayFlushInfo {
	/** The pass limit the flush ran into. */
	readonly limit: number;
	/** How many effects were still queued when it stopped. */
	readonly queued: number;
}

/**
 * A realm's queue of marked effects, and whether a flush is running or
 * scheduled. Mutable, and held only by its realm.
 */
export interface Flush {
	/** Whether a flush is running; work queued during it runs in a later pass. */
	flushing: boolean;
	/** Whether a deferred flush is already scheduled. */
	scheduled: boolean;
	/**
	 * How many holds are open: work that defers the flush until it returns,
	 * outside any transaction (an effect's first run).
	 */
	holds: number;
	/** The effects marked since the last pass, in the order they were marked. */
	queue: QueuedWork[];
	/**
	 * How many queued works own a live work now. While none does, no work
	 * has a queued owner, so a pass runs each work without walking up.
	 */
	queuedOwners: number;
	/** Defers a flush; runs it at once when absent. */
	readonly scheduleFlush: ((flush: () => void) => void) | undefined;
}

/**
 * A new, idle flush.
 *
 * @param scheduleFlush Defers each flush, or `undefined` to flush at once
 * @returns The flush, with nothing queued
 */
export function flushState(
	scheduleFlush: ((flush: () => void) => void) | undefined,
): Flush {
	return {
		flushing: false,
		scheduled: false,
		holds: 0,
		queue: [],
		queuedOwners: 0,
		scheduleFlush,
	};
}

/**
 * Queues an effect's work for the next pass.
 *
 * @param options The flush, and the work
 */
export function enqueue({
	flush,
	work,
}: {
	readonly flush: Flush;
	readonly work: QueuedWork;
}): void {
	flush.queue.push(work);
}

/**
 * Flushes now, or schedules a deferred flush, if work is queued and no
 * flush is running or held. A deferred flush that arrives while `postpone`
 * says so does nothing: a transaction is open, and settles the realm when
 * it commits.
 *
 * @param options The flush, and whether a deferred flush must wait
 */
export function settle({
	flush,
	postpone,
}: {
	readonly flush: Flush;
	readonly postpone: () => boolean;
}): void {
	if (flush.flushing || flush.holds > 0 || flush.queue.length === 0) return;
	const { scheduleFlush } = flush;
	if (scheduleFlush === undefined) {
		runPasses(flush);
		return;
	}
	if (flush.scheduled) return;
	flush.scheduled = true;
	scheduleFlush(() => {
		flush.scheduled = false;
		if (flush.flushing || flush.holds > 0 || postpone()) return;
		runPasses(flush);
	});
}

/** Runs passes until the queue is empty, or panics past the pass limit. */
function runPasses(flush: Flush): void {
	flush.flushing = true;
	try {
		let passes = 0;
		while (flush.queue.length > 0) {
			if (passes === FLUSH_PASS_LIMIT) runaway(flush);
			passes++;
			const pass = flush.queue;
			flush.queue = [];
			// Owners a pass ran early, which its own entries for them then skip
			const ran = new Set<QueuedWork>();
			for (const work of pass) {
				if (ran.has(work)) continue;
				runOwnersFirst({ flush, work, ran });
			}
		}
	} finally {
		flush.flushing = false;
	}
}

/**
 * Runs `work`, after every queued owner above it, outermost first: an
 * owner's re-run disposes what its last run made, so a child it replaces
 * doesn't run for the change that replaces it, and one it keeps runs after.
 */
function runOwnersFirst({
	flush,
	work,
	ran,
}: {
	readonly flush: Flush;
	readonly work: QueuedWork;
	readonly ran: Set<QueuedWork>;
}): void {
	ran.add(work);
	// No queued work owns anything, so no owner of this one is queued
	if (flush.queuedOwners === 0) {
		work.run();
		return;
	}
	const owners: QueuedWork[] = [];
	for (let owner = work.owner; owner !== undefined; owner = owner.owner) {
		if (owner.isQueued()) owners.push(owner);
	}
	for (const owner of owners.reverse()) {
		ran.add(owner);
		owner.run();
	}
	work.run();
}

/** Drops the queue and panics with `atum/RunawayFlush`. */
function runaway(flush: Flush): never {
	const dropped = flush.queue;
	flush.queue = [];
	for (const work of dropped) work.drop();
	return raiseToPanic(
		issue<RunawayFlushInfo>({
			value: { limit: FLUSH_PASS_LIMIT, queued: dropped.length },
			code: "atum/RunawayFlush",
			message: "A flush ran its pass limit with effects still queued.",
			hint: "An effect that writes a signal it reads, without converging, queues itself forever: make the write conditional, or read the signal with peek.",
		}),
		{
			message: `a flush ran ${FLUSH_PASS_LIMIT} passes with ${dropped.length} effect(s) still queued`,
		},
	);
}
