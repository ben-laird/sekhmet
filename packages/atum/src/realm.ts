/**
 * The realm: one reactive world, holding what Solid keeps in module
 * globals (the computation now reading, the owner now creating, the
 * transaction) as a value instead.
 *
 * @module
 */

import type { Lifetime } from "@sekhmet/lifetime";
import type { PanicBoundary } from "@sekhmet/panic/mini";
import { getStructParams, Struct } from "@sekhmet/primordials/struct";
import type { Run } from "./edges.ts";
import { type Transaction, transaction } from "./transaction.ts";

/** What a realm is made of when it is built. */
export interface RealmOptions {
	/**
	 * The panic boundary every effect body runs under: a panicking effect
	 * ends `Panicked`, reported once, and its siblings keep running.
	 */
	readonly panics: PanicBoundary;
	/**
	 * Defers each flush: called with the flush once the outermost write or
	 * `batch` returns with effects queued, at most once until it runs. When
	 * absent, effects flush synchronously, before that write returns.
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
}

/**
 * Internal: who is reading and who owns what is made, now.
 */
export interface Frame {
	/** The computation run now tracking reads, if any. */
	readonly run: Run | undefined;
	/** The lifetime that owns an effect made now, if any. */
	readonly owner: Lifetime | undefined;
	/** Whether a memo is computing, where a write is a panic. */
	readonly inMemo: boolean;
}

/**
 * Internal: what a realm holds, which no public path exports.
 */
export interface RealmState {
	/** The boundary effect bodies run under. */
	readonly panics: PanicBoundary;
	/** The batch depth, the queue of marked effects, and the flush. */
	readonly transaction: Transaction;
	/** The reader and owner now; swapped by {@linkcode within}. */
	frame: Frame;
}

/**
 * One reactive world. Every signal, memo and effect belongs to the realm
 * it was made with: the realm knows which computation is reading now, so
 * `a.get()` subscribes to `a` with no module-level state, and it holds the
 * transaction that decides when effects run.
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
export class Realm extends Struct<RealmState> {}

/**
 * Makes a realm: a new, empty reactive world.
 *
 * @param options The panic boundary, and how to schedule a flush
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
		transaction: transaction(options.scheduleFlush),
		frame: { run: undefined, owner: undefined, inMemo: false },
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
