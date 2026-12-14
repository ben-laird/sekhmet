/**
 * The realm: one reactive world, holding what Solid keeps in module
 * globals (the computation now reading, the owner now creating, the
 * queue of effects to flush) as a value instead, with the transaction
 * context its writes join.
 *
 * @module
 */

import type { Lifetime } from "@sekhmet/lifetime";
import type { PanicBoundary } from "@sekhmet/panic/mini";
import { getStructParams, Struct } from "@sekhmet/primordials/struct";
import { type TransactionContext, transactionContext } from "@sekhmet/seshat";
import type { Run } from "./edges.ts";
import { type Flush, flushState, type QueuedWork } from "./flush.ts";
import { type Journal, journal } from "./transaction.ts";

/** What a realm is made of when it is built. */
export interface RealmOptions {
	/**
	 * The panic boundary every effect body runs under: a panicking effect
	 * ends `Panicked`, reported once, and its siblings keep running.
	 */
	readonly panics: PanicBoundary;
	/**
	 * Defers each flush: called with the flush once a write outside any
	 * transaction returns, or the outermost transaction commits, with
	 * effects queued, at most once until it runs. When absent, effects
	 * flush synchronously, before that write or commit returns.
	 *
	 * @example
	 * ```ts
	 * import { realm } from "@sekhmet/atum";
	 * import { definePanicRuntime } from "@sekhmet/panic";
	 *
	 * // Flush on a microtask, after the synchronous code that wrote
	 * const deferred = realm({
	 * 	panics: definePanicRuntime(),
	 * 	scheduleFlush: (flush) => queueMicrotask(flush),
	 * });
	 * ```
	 */
	readonly scheduleFlush?: (flush: () => void) => void;
	/**
	 * The `@sekhmet/seshat` context its writes join. Share one with other
	 * participants to make atum commit and roll back together with them; a
	 * `transact` on it makes its writes tentative, and an `Err` or a panic
	 * puts every signal and memo back and runs no effect. When absent, the
	 * realm makes a private one; `realm.transactions()` returns either.
	 *
	 * @example
	 * ```ts
	 * import { realm, signal } from "@sekhmet/atum";
	 * import { Err } from "@sekhmet/enum/result";
	 * import { definePanicRuntime } from "@sekhmet/panic";
	 * import { transact, transactionContext } from "@sekhmet/seshat";
	 * import { assertEquals } from "@std/assert";
	 *
	 * const transactions = transactionContext();
	 * const world = realm({ panics: definePanicRuntime(), transactions });
	 * const { reader, writer } = signal({ realm: world, initial: 1 });
	 *
	 * transact({
	 * 	context: transactions,
	 * 	run: () => {
	 * 		writer.set(2);
	 * 		return Err("changed my mind");
	 * 	},
	 * });
	 * assertEquals(reader.peek(), 1);
	 * ```
	 */
	readonly transactions?: TransactionContext;
}

/**
 * Internal: who is reading and who owns what is made, now.
 */
export interface Frame {
	/** The computation run now tracking reads, if any. */
	readonly run: Run | undefined;
	/** The lifetime that owns an effect made now, if any. */
	readonly owner: Lifetime | undefined;
	/**
	 * The queued work of the effect whose run is the owner now, so the flush
	 * runs it before what it owns; `undefined` under a `root`.
	 */
	readonly ownerWork: QueuedWork | undefined;
	/** Whether a memo is computing, where a write is a panic. */
	readonly inMemo: boolean;
}

/**
 * Internal: what a realm holds, which no public path exports.
 */
export interface RealmState {
	/** The boundary effect bodies run under. */
	readonly panics: PanicBoundary;
	/** The context its writes join. */
	readonly transactions: TransactionContext;
	/** The queue of marked effects, and the flush. */
	readonly flush: Flush;
	/** What it defers for its open transactions. */
	readonly journal: Journal;
	/**
	 * Counts every write that changed a signal: the clock a detached memo
	 * validates by. A rollback never turns it back.
	 */
	writes: number;
	/** The reader and owner now; swapped by {@linkcode within}. */
	frame: Frame;
}

/**
 * One reactive world. Every signal, memo and effect belongs to the realm
 * it was made with: the realm knows which computation is reading now, so
 * `a.get()` subscribes to `a` with no module-level state, and it holds the
 * queue of effects and the transaction context that decide when they run.
 *
 * @example
 * ```ts
 * import { realm, signal } from "@sekhmet/atum";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { assertEquals } from "@std/assert";
 *
 * const world = realm({ panics: definePanicRuntime() });
 * const count = signal({ realm: world, initial: 1 });
 * assertEquals(count.reader.get(), 1);
 * ```
 */
export class Realm extends Struct<RealmState> {
	/**
	 * The `@sekhmet/seshat` context the realm's writes join: the one passed
	 * as `realm({ transactions })`, or the private one it made. Open a
	 * `transact` on it to make writes tentative and roll them back with an
	 * `Err`.
	 *
	 * @returns The realm's transaction context
	 *
	 * @example
	 * ```ts
	 * import { realm, signal } from "@sekhmet/atum";
	 * import { Err } from "@sekhmet/enum/result";
	 * import { definePanicRuntime } from "@sekhmet/panic";
	 * import { transact } from "@sekhmet/seshat";
	 * import { assertEquals } from "@std/assert";
	 *
	 * const world = realm({ panics: definePanicRuntime() });
	 * const { reader, writer } = signal({ realm: world, initial: 1 });
	 *
	 * transact({
	 * 	context: world.transactions(),
	 * 	run: () => {
	 * 		writer.set(2);
	 * 		return Err("changed my mind");
	 * 	},
	 * });
	 * assertEquals(reader.peek(), 1);
	 * ```
	 */
	transactions(): TransactionContext {
		return getStructParams(this).transactions;
	}
}

/**
 * Makes a realm: a new, empty reactive world.
 *
 * @param options The panic boundary, how to schedule a flush, and the
 *   transaction context
 * @returns The realm
 *
 * @example
 * ```ts
 * import { realm } from "@sekhmet/atum";
 * import { definePanicRuntime } from "@sekhmet/panic";
 *
 * const world = realm({ panics: definePanicRuntime() });
 * ```
 */
export function realm(options: RealmOptions): Realm {
	return new Realm({
		panics: options.panics,
		transactions: options.transactions ?? transactionContext(),
		flush: flushState(options.scheduleFlush),
		journal: journal(),
		writes: 0,
		frame: {
			run: undefined,
			owner: undefined,
			ownerWork: undefined,
			inMemo: false,
		},
	});
}

/**
 * Internal: reads a realm's state.
 *
 * @param realm The realm
 * @returns Its mutable state
 */
export function stateOf(realm: Realm): RealmState {
	return getStructParams(realm);
}

/**
 * Internal: runs `run` with `frame` as the realm's frame, then puts the
 * previous frame back, even if `run` throws.
 *
 * @template T What `run` returns
 * @param options The realm's state, the frame, and the work
 * @returns What `run` returned
 */
export function within<T>({
	state,
	frame,
	run,
}: {
	readonly state: RealmState;
	readonly frame: Frame;
	readonly run: () => T;
}): T {
	const saved = state.frame;
	state.frame = frame;
	try {
		return run();
	} finally {
		state.frame = saved;
	}
}
