/**
 * Internal: the flush. The effects a write marks wait in the realm's queue
 * until the write's transaction commits, or, for a write made outside any
 * transaction, until the write returns; then one flush runs them, pass by
 * pass, until the queue is empty.
 *
 * Owners run first: before a piece of work runs, every queued owner above
 * it runs, top-down, so an effect never runs on state the re-run of an
 * effect that owns it is about to replace (and dispose it with).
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
	 * its next run; `undefined` under a `root`.
	 */
	readonly owner: QueuedWork | undefined;
	/** Whether it is queued now, waiting for a pass to run it. */
	readonly isQueued: () => boolean;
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
				runOwnersFirst({ work, ran });
			}
		}
	} finally {
		flush.flushing = false;
	}
}

/**
 * Runs `work`, after every queued owner above it, outermost first: an
 * owner's re-run disposes what its last run made, so a child it replaces
 * never runs on the change that replaces it, and one it keeps runs after.
 */
function runOwnersFirst({
	work,
	ran,
}: {
	readonly work: QueuedWork;
	readonly ran: Set<QueuedWork>;
}): void {
	const owners: QueuedWork[] = [];
	for (let owner = work.owner; owner !== undefined; owner = owner.owner) {
		if (owner.isQueued()) owners.push(owner);
	}
	for (const owner of owners.reverse()) {
		ran.add(owner);
		owner.run();
	}
	ran.add(work);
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
