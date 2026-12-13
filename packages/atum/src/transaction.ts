/**
 * The transaction: how deep the realm is in writes and batches, the work
 * queued until the outermost one returns, and the flush that runs it.
 *
 * This module is the one seam between atum and "when do effects run" (#345
 * may later drive it from a general transactions framework). The graph
 * only opens and closes a level ({@linkcode begin}, {@linkcode end}, or
 * {@linkcode transact} around both), records a write
 * ({@linkcode recordWrite}), and queues a marked effect
 * ({@linkcode enqueue}); nothing else flushes or notifies.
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

/** Work an effect queued: run it at the flush, or drop it at a runaway. */
export interface QueuedWork {
	/** Validates the effect and runs it if a source changed. Never throws. */
	readonly run: () => void;
	/** Forgets the mark, so a later change queues the effect again. */
	readonly drop: () => void;
}

/** The facts of an `atum/RunawayFlush` issue. */
export interface RunawayFlushInfo {
	/** The pass limit the flush ran into. */
	readonly limit: number;
	/** How many effects were still queued when it stopped. */
	readonly queued: number;
}

/**
 * A realm's transaction state. Mutable, and held only by its realm.
 */
export interface Transaction {
	/** How many writes and batches are open; the flush waits for 0. */
	depth: number;
	/** Whether a flush is running; writes during it queue more passes. */
	flushing: boolean;
	/** Whether a deferred flush is already scheduled. */
	scheduled: boolean;
	/** The effects marked since the last pass, in the order they were marked. */
	queue: QueuedWork[];
	/** Counts every recorded write: the clock a detached memo validates by. */
	writes: number;
	/** Defers a flush; runs it at once when absent. */
	readonly scheduleFlush: ((flush: () => void) => void) | undefined;
}

/**
 * A new, idle transaction.
 *
 * @param scheduleFlush Defers each flush, or `undefined` to flush at once
 * @returns The transaction, at depth 0 with nothing queued
 */
export function transaction(
	scheduleFlush: ((flush: () => void) => void) | undefined,
): Transaction {
	return {
		depth: 0,
		flushing: false,
		scheduled: false,
		queue: [],
		writes: 0,
		scheduleFlush,
	};
}

/**
 * Opens a level: a write or a batch has started.
 *
 * @param transaction The transaction
 */
export function begin(transaction: Transaction): void {
	transaction.depth++;
}

/**
 * Closes a level that returned, flushing if it was the outermost.
 *
 * @param transaction The transaction
 */
export function end(transaction: Transaction): void {
	transaction.depth--;
	if (transaction.depth === 0) settle(transaction);
}

/**
 * Runs `run` one level deeper: {@linkcode begin}, then {@linkcode end} if
 * it returned. A `run` that throws closes its level without flushing, and
 * leaves what it queued for the next flush.
 *
 * @template T What `run` returns
 * @param options The transaction, and the work to run inside it
 * @returns What `run` returned
 */
export function transact<T>({
	transaction,
	run,
}: {
	readonly transaction: Transaction;
	readonly run: () => T;
}): T {
	begin(transaction);
	let returned = false;
	try {
		const value = run();
		returned = true;
		return value;
	} finally {
		if (returned) end(transaction);
		else transaction.depth--;
	}
}

/**
 * Records a write that changed a cell: ticks the write clock and sends the
 * cell's change mark, now.
 *
 * @param options The transaction, and how to notify the cell's readers
 */
export function recordWrite({
	transaction,
	notify,
}: {
	readonly transaction: Transaction;
	readonly notify: () => void;
}): void {
	transaction.writes++;
	notify();
}

/**
 * Queues an effect's work for the next pass.
 *
 * @param options The transaction, and the work
 */
export function enqueue({
	transaction,
	work,
}: {
	readonly transaction: Transaction;
	readonly work: QueuedWork;
}): void {
	transaction.queue.push(work);
}

/** Flushes now, or schedules a flush, if there is work and none is running. */
function settle(transaction: Transaction): void {
	if (transaction.flushing || transaction.queue.length === 0) return;
	const { scheduleFlush } = transaction;
	if (scheduleFlush === undefined) {
		flush(transaction);
		return;
	}
	if (transaction.scheduled) return;
	transaction.scheduled = true;
	scheduleFlush(() => {
		transaction.scheduled = false;
		// A batch open when the deferred flush arrives settles when it returns
		if (transaction.depth > 0 || transaction.flushing) return;
		flush(transaction);
	});
}

/** Runs passes until the queue is empty, or panics past the pass limit. */
function flush(transaction: Transaction): void {
	transaction.flushing = true;
	try {
		let passes = 0;
		while (transaction.queue.length > 0) {
			if (passes === FLUSH_PASS_LIMIT) runaway(transaction);
			passes++;
			const pass = transaction.queue;
			transaction.queue = [];
			for (const work of pass) work.run();
		}
	} finally {
		transaction.flushing = false;
	}
}

/** Drops the queue and panics with `atum/RunawayFlush`. */
function runaway(transaction: Transaction): never {
	const dropped = transaction.queue;
	transaction.queue = [];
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
