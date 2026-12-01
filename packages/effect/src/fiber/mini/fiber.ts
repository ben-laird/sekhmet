/**
 * Fiber state machine and lifecycle functions.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini/exit";
import { Err, type Result } from "@sekhmet/enum/result/mini";
import { getStructParams, Struct } from "@sekhmet/primordials/struct";
import {
	Cancelled,
	type FiberError,
	type FiberResult,
} from "../../fiber-error/mini/core.ts";
import type { FiberState } from "../../fiber-state/mini/core.ts";
import type { Runtime } from "../../runtime/runtime.ts";

/**
 * Callback invoked when a fiber completes, receiving its final result.
 *
 * It names the mini classes, in main too: main's `join` takes a callback of a
 * main `Result` of a main `FiberError`, and this fits there, since a main
 * result is a mini one.
 *
 * @template T - Success value type
 * @template E - Error type
 */
export type Finalizer<T, E> = (result: FiberResult<T, E>) => void;

/**
 * Parameters for the Fiber struct.
 *
 * @template I - Input type
 * @template T - Success value type
 * @template E - Error type
 */
export interface FiberParams<I, T, E> {
	/**
	 * Unique identifier for this fiber.
	 */
	id: string;

	/**
	 * Current execution state of the fiber.
	 */
	fiberState: FiberState<I, T, E>;

	/**
	 * The runtime environment this fiber executes within.
	 */
	runtime: Runtime<I>;
}

/**
 * A Fiber represents a running instance of an effect.
 * It tracks the execution state and can be cancelled or queried for results.
 *
 * @template I - Input type
 * @template T - Success value type
 * @template E - Error type
 */
export class Fiber<I, T, E> extends Struct<FiberParams<I, T, E>> {}

/**
 * Registers a finalizer callback to be invoked when the fiber completes.
 * If the fiber has already completed, the callback is invoked immediately.
 *
 * @template I - Input type
 * @template T - Success value type
 * @template E - Error type
 * @param self - The fiber to observe
 * @param finalizer - Callback to invoke with the fiber's result
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Success } from "@sekhmet/effect/effect/mini";
 * import { fork, join } from "@sekhmet/effect/fiber/mini";
 * import { Runtime } from "@sekhmet/effect/runtime";
 * import { Scheduler, sync } from "@sekhmet/effect/scheduler";
 * import { unwrap } from "@sekhmet/enum/result/mini";
 *
 * const runtime = new Runtime({
 *   input: undefined,
 *   config: { scheduler: new Scheduler({ schedule: sync() }) },
 * });
 * const fiber = fork(runtime, Success(42));
 *
 * const values: number[] = [];
 * join(fiber, (result) => values.push(unwrap(result)));
 * assertEquals(values, [42]);
 * ```
 */
export function join<I, T, E>(
	self: Fiber<I, T, E>,
	finalizer: (result: Result<T, FiberError<E>>) => void,
): void {
	const { fiberState } = getStructParams(self);

	match(fiberState)({
		Queued: ({ finalizers }) => {
			finalizers.push(finalizer);
		},
		Running: ({ finalizers }) => {
			finalizers.push(finalizer);
		},
		Suspended: ({ finalizers }) => {
			finalizers.push(finalizer);
		},
		Complete: (result) => {
			finalizer(result);
		},
	});
}

/**
 * Cancels a running fiber, stopping its execution and calling any cleanup functions.
 *
 * @template I - Input type
 * @template T - Success value type
 * @template E - Error type
 * @param self - The fiber to cancel
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Async } from "@sekhmet/effect/continuation";
 * import { Effect } from "@sekhmet/effect/effect/mini";
 * import { cancel, fork, join } from "@sekhmet/effect/fiber/mini";
 * import { isCancelled } from "@sekhmet/effect/fiber-error/mini";
 * import { Runtime } from "@sekhmet/effect/runtime";
 * import { Scheduler, sync } from "@sekhmet/effect/scheduler";
 * import { isErrAnd } from "@sekhmet/enum/result/mini";
 *
 * let cleanedUp = false;
 * // Suspends on async work that never resolves on its own
 * const forever = new Effect<void, number, never>(() =>
 *   Async(() => () => {
 *     cleanedUp = true;
 *   })
 * );
 *
 * const runtime = new Runtime({
 *   input: undefined,
 *   config: { scheduler: new Scheduler({ schedule: sync() }) },
 * });
 * const fiber = fork(runtime, forever);
 * const endedCancelled: boolean[] = [];
 * join(fiber, (result) => {
 *   endedCancelled.push(isErrAnd(result, (error) => isCancelled(error)));
 * });
 *
 * cancel(fiber);
 *
 * assertEquals(cleanedUp, true);
 * assertEquals(endedCancelled, [true]);
 * ```
 */
export function cancel<I, T, E>(self: Fiber<I, T, E>): void {
	const { fiberState } = getStructParams(self);
	const result: FiberResult<T, E> = Err(Cancelled<E>());

	// Mark Complete before any callback runs, so re-entrant cancels are no-ops.
	match(fiberState)({
		Queued: ({ finalizers }) => {
			getStructParams(fiberState).variant = ["Complete", result];
			runFinalizers(finalizers, result);
		},
		Running: ({ finalizers }) => {
			getStructParams(fiberState).variant = ["Complete", result];
			runFinalizers(finalizers, result);
		},
		Suspended: ({ cancellation, finalizers }) => {
			getStructParams(fiberState).variant = ["Complete", result];
			try {
				cancellation?.();
			} catch (err: unknown) {
				// Joiners must still learn of the cancellation; report the cleanup failure.
				console.error("Fiber cancellation cleanup threw:", err);
			}
			runFinalizers(finalizers, result);
		},
		Complete: () => {},
	});
}

/**
 * Runs every finalizer, isolating each one: a throw is logged and the rest
 * still run. Logging, not rethrowing, keeps a faulty joiner from escaping
 * into the scheduler or the caller of cancel.
 */
function runFinalizers<T, E>(
	finalizers: Finalizer<T, E>[],
	result: FiberResult<T, E>,
): void {
	for (const finalizer of finalizers) {
		try {
			finalizer(result);
		} catch (err: unknown) {
			console.error("Fiber finalizer threw:", err);
		}
	}
}
