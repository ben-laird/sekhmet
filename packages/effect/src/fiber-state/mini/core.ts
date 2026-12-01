/**
 * The {@linkcode FiberState} class and its `Queued`, `Running`, `Suspended` and `Complete`
 * constructors.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini";
import type { Cancellation } from "../../continuation/mini/core.ts";
import type { Effect, EffectOutput } from "../../effect/mini/effect.ts";
import type { Finalizer } from "../../fiber/mini/fiber.ts";
import type { FiberResult } from "../../fiber-error/mini/core.ts";

/**
 * State of a fiber that is waiting to begin execution.
 *
 * @template I - Input type
 * @template T - Success value type
 * @template E - Error type
 */
export interface QueuedFiberState<I, T, E> {
	/** The effect this fiber will run. */
	effect: Effect<I, T, E>;
	/** Callbacks to invoke when the fiber completes. */
	finalizers: Finalizer<T, E>[];
}

/**
 * State of a fiber that is actively executing.
 *
 * @template T - Success value type
 * @template E - Error type
 */
export interface RunningFiberState<T, E> {
	/** The current continuation being processed. */
	currentOutput: EffectOutput<T, E>;
	/** Callbacks to invoke when the fiber completes. */
	finalizers: Finalizer<T, E>[];
}

/**
 * State of a fiber that is suspended, waiting for an async operation.
 *
 * @template T - Success value type
 * @template E - Error type
 */
export interface SuspendedFiberState<T, E> {
	/** Function to cancel the pending async operation. */
	cancellation: Cancellation;
	/** Callbacks to invoke when the fiber completes. */
	finalizers: Finalizer<T, E>[];
}

/**
 * The variants of a {@linkcode FiberState}, for type-level work on them.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 */
type Variants<I, T, E> = Split<{
	/** The fiber is created and waiting to start. */
	Queued: [state: QueuedFiberState<I, T, E>];
	/** The fiber is stepping through its continuations. */
	Running: [state: RunningFiberState<T, E>];
	/** The fiber is waiting on async work. */
	Suspended: [state: SuspendedFiberState<T, E>];
	/** The fiber finished with its result. */
	Complete: [result: FiberResult<T, E>];
}>;

export type { Variants as FiberStateVariants };

/**
 * Where a fiber is in its run: `Queued` (created, not started), `Running`
 * (stepping through its continuations), `Suspended` (waiting on async work)
 * or `Complete` (finished with its result).
 *
 * A fiber's state is the one value that changes in place as the fiber runs,
 * so a predicate's narrowing holds only until the fiber next steps. It holds
 * its result as a mini one, in main too, so `match` hands the `Complete` arm a
 * mini `Result` even for a main fiber state; main's `complete`,
 * `isCompleteAnd`, `expectComplete` and `unwrapComplete` set hand out main ones.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Complete, type FiberState } from "@sekhmet/effect/fiber-state/mini";
 *
 * const state: FiberState<void, number, string> = Complete(Ok(42));
 * const line = match(state)({
 * 	Queued: () => "queued",
 * 	Running: () => "running",
 * 	Suspended: () => "suspended",
 * 	Complete: () => "complete",
 * });
 *
 * assertEquals(line, "complete");
 * ```
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 */
export class FiberState<I, T, E> extends Enum<Variants<I, T, E>> {}

/**
 * The fiber is created and waiting to start.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param state The queued fiber's record
 * @returns The `Queued` fiber state
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Success } from "@sekhmet/effect/effect/mini";
 * import { isQueued, Queued, type QueuedFiberState } from "@sekhmet/effect/fiber-state/mini";
 *
 * const queuedState: QueuedFiberState<void, number, string> = { effect: Success(1), finalizers: [] };
 *
 * assertEquals(isQueued(Queued(queuedState)), true);
 * ```
 */
export function Queued<I, T, E>(
	state: QueuedFiberState<I, T, E>,
): FiberState<I, T, E> {
	return new FiberState<I, T, E>("Queued", state);
}

/**
 * The fiber is stepping through its continuations.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param state The running fiber's record
 * @returns The `Running` fiber state
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Ready } from "@sekhmet/effect/continuation/mini";
 * import { isRunning, Running, type RunningFiberState } from "@sekhmet/effect/fiber-state/mini";
 *
 * const runningState: RunningFiberState<number, string> = { currentOutput: Ready(Ok(1)), finalizers: [] };
 *
 * assertEquals(isRunning(Running(runningState)), true);
 * ```
 */
export function Running<I, T, E>(
	state: RunningFiberState<T, E>,
): FiberState<I, T, E> {
	return new FiberState<I, T, E>("Running", state);
}

/**
 * The fiber is waiting on async work.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param state The suspended fiber's record
 * @returns The `Suspended` fiber state
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isSuspended, Suspended, type SuspendedFiberState } from "@sekhmet/effect/fiber-state/mini";
 *
 * const suspendedState: SuspendedFiberState<number, string> = { cancellation: undefined, finalizers: [] };
 *
 * assertEquals(isSuspended(Suspended(suspendedState)), true);
 * ```
 */
export function Suspended<I, T, E>(
	state: SuspendedFiberState<T, E>,
): FiberState<I, T, E> {
	return new FiberState<I, T, E>("Suspended", state);
}

/**
 * The fiber finished with its result.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param result The fiber's result
 * @returns The `Complete` fiber state
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import type { FiberResult } from "@sekhmet/effect/fiber-error/mini";
 * import { Complete, isComplete } from "@sekhmet/effect/fiber-state/mini";
 *
 * const result: FiberResult<number, string> = Ok(1);
 *
 * assertEquals(isComplete(Complete(result)), true);
 * ```
 */
export function Complete<I, T, E>(
	result: FiberResult<T, E>,
): FiberState<I, T, E> {
	return new FiberState<I, T, E>("Complete", result);
}
