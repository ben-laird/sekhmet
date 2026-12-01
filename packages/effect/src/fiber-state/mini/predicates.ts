/**
 * Testing a fiber state: `isQueued`, `isRunning`, `isSuspended` and `isComplete`,
 * each payload kind with an `…And` form that also tests what it holds.
 *
 * @module
 */

import {
	type Enum,
	type Isolate,
	isolate,
	isolateAnd,
} from "@sekhmet/enum/core/mini";
import type { Result } from "@sekhmet/enum/result/mini";
import type { FiberError } from "../../fiber-error/mini/core.ts";
import type {
	FiberState,
	FiberStateVariants,
	QueuedFiberState,
	RunningFiberState,
	SuspendedFiberState,
} from "./core.ts";

/**
 * Checks whether a fiber state is `Queued`: the fiber is created and waiting to start.
 *
 * Narrows the variant, so the queued fiber's record can be read directly.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param self The fiber state to check
 * @returns Whether it is `Queued`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Success } from "@sekhmet/effect/effect/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Ready } from "@sekhmet/effect/continuation/mini";
 * import { type FiberState, isQueued, Queued, type QueuedFiberState, Running, type RunningFiberState } from "@sekhmet/effect/fiber-state/mini";
 *
 * const queuedState: QueuedFiberState<void, number, string> = { effect: Success(1), finalizers: [] };
 * const runningState: RunningFiberState<number, string> = { currentOutput: Ready(Ok(1)), finalizers: [] };
 *
 * const held: FiberState<void, number, string> = Queued(queuedState);
 * const other: FiberState<void, number, string> = Running(runningState);
 *
 * assertEquals(isQueued(held), true);
 * assertEquals(isQueued(other), false);
 * ```
 */
export function isQueued<I, T, E>(
	self: FiberState<I, T, E>,
): self is Enum<Isolate<FiberStateVariants<I, T, E>, "Queued">> &
	FiberState<I, T, E> {
	return isolate(self, "Queued");
}

/**
 * Checks whether a fiber state is `Queued`, with the queued fiber's record satisfying a
 * predicate.
 *
 * On a fiber state already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param self The fiber state to check
 * @param predicate Tests the queued fiber's record
 * @returns Whether it is `Queued` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Success } from "@sekhmet/effect/effect/mini";
 * import { type FiberState, isQueuedAnd, Queued, type QueuedFiberState } from "@sekhmet/effect/fiber-state/mini";
 *
 * const queuedState: QueuedFiberState<void, number, string> = { effect: Success(1), finalizers: [] };
 *
 * const held: FiberState<void, number, string> = Queued(queuedState);
 *
 * assertEquals(isQueuedAnd(held, (state) => state === queuedState), true);
 * assertEquals(isQueuedAnd(held, () => false), false);
 * ```
 */
export function isQueuedAnd<I, T, E>(
	self: Enum<Isolate<FiberStateVariants<I, T, E>, "Queued">> &
		FiberState<I, T, E>,
	predicate: (state: QueuedFiberState<I, T, E>) => boolean,
): boolean;
/**
 * Checks whether a fiber state is `Queued`, with the queued fiber's record satisfying a
 * predicate, narrowing the variant when it is: the form for a fiber state
 * not yet narrowed to `Queued`.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param self The fiber state to check
 * @param predicate Tests the queued fiber's record
 * @returns Whether it is `Queued` and the predicate holds
 */
export function isQueuedAnd<I, T, E>(
	self: FiberState<I, T, E>,
	predicate: (state: QueuedFiberState<I, T, E>) => boolean,
): self is Enum<Isolate<FiberStateVariants<I, T, E>, "Queued">> &
	FiberState<I, T, E>;
export function isQueuedAnd<I, T, E>(
	self: FiberState<I, T, E>,
	predicate: (state: QueuedFiberState<I, T, E>) => boolean,
): boolean {
	return isolateAnd(self, "Queued", predicate);
}

/**
 * Checks whether a fiber state is `Running`: the fiber is stepping through its continuations.
 *
 * Narrows the variant, so the running fiber's record can be read directly.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param self The fiber state to check
 * @returns Whether it is `Running`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Ready } from "@sekhmet/effect/continuation/mini";
 * import { type FiberState, isRunning, Running, type RunningFiberState, Suspended, type SuspendedFiberState } from "@sekhmet/effect/fiber-state/mini";
 *
 * const runningState: RunningFiberState<number, string> = { currentOutput: Ready(Ok(1)), finalizers: [] };
 * const suspendedState: SuspendedFiberState<number, string> = { cancellation: undefined, finalizers: [] };
 *
 * const held: FiberState<void, number, string> = Running(runningState);
 * const other: FiberState<void, number, string> = Suspended(suspendedState);
 *
 * assertEquals(isRunning(held), true);
 * assertEquals(isRunning(other), false);
 * ```
 */
export function isRunning<I, T, E>(
	self: FiberState<I, T, E>,
): self is Enum<Isolate<FiberStateVariants<I, T, E>, "Running">> &
	FiberState<I, T, E> {
	return isolate(self, "Running");
}

/**
 * Checks whether a fiber state is `Running`, with the running fiber's record satisfying a
 * predicate.
 *
 * On a fiber state already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param self The fiber state to check
 * @param predicate Tests the running fiber's record
 * @returns Whether it is `Running` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Ready } from "@sekhmet/effect/continuation/mini";
 * import { type FiberState, isRunningAnd, Running, type RunningFiberState } from "@sekhmet/effect/fiber-state/mini";
 *
 * const runningState: RunningFiberState<number, string> = { currentOutput: Ready(Ok(1)), finalizers: [] };
 *
 * const held: FiberState<void, number, string> = Running(runningState);
 *
 * assertEquals(isRunningAnd(held, (state) => state === runningState), true);
 * assertEquals(isRunningAnd(held, () => false), false);
 * ```
 */
export function isRunningAnd<I, T, E>(
	self: Enum<Isolate<FiberStateVariants<I, T, E>, "Running">> &
		FiberState<I, T, E>,
	predicate: (state: RunningFiberState<T, E>) => boolean,
): boolean;
/**
 * Checks whether a fiber state is `Running`, with the running fiber's record satisfying a
 * predicate, narrowing the variant when it is: the form for a fiber state
 * not yet narrowed to `Running`.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param self The fiber state to check
 * @param predicate Tests the running fiber's record
 * @returns Whether it is `Running` and the predicate holds
 */
export function isRunningAnd<I, T, E>(
	self: FiberState<I, T, E>,
	predicate: (state: RunningFiberState<T, E>) => boolean,
): self is Enum<Isolate<FiberStateVariants<I, T, E>, "Running">> &
	FiberState<I, T, E>;
export function isRunningAnd<I, T, E>(
	self: FiberState<I, T, E>,
	predicate: (state: RunningFiberState<T, E>) => boolean,
): boolean {
	return isolateAnd(self, "Running", predicate);
}

/**
 * Checks whether a fiber state is `Suspended`: the fiber is waiting on async work.
 *
 * Narrows the variant, so the suspended fiber's record can be read directly.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param self The fiber state to check
 * @returns Whether it is `Suspended`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import type { FiberResult } from "@sekhmet/effect/fiber-error/mini";
 * import { Complete, type FiberState, isSuspended, Suspended, type SuspendedFiberState } from "@sekhmet/effect/fiber-state/mini";
 *
 * const suspendedState: SuspendedFiberState<number, string> = { cancellation: undefined, finalizers: [] };
 * const result: FiberResult<number, string> = Ok(1);
 *
 * const held: FiberState<void, number, string> = Suspended(suspendedState);
 * const other: FiberState<void, number, string> = Complete(result);
 *
 * assertEquals(isSuspended(held), true);
 * assertEquals(isSuspended(other), false);
 * ```
 */
export function isSuspended<I, T, E>(
	self: FiberState<I, T, E>,
): self is Enum<Isolate<FiberStateVariants<I, T, E>, "Suspended">> &
	FiberState<I, T, E> {
	return isolate(self, "Suspended");
}

/**
 * Checks whether a fiber state is `Suspended`, with the suspended fiber's record satisfying a
 * predicate.
 *
 * On a fiber state already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param self The fiber state to check
 * @param predicate Tests the suspended fiber's record
 * @returns Whether it is `Suspended` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { type FiberState, isSuspendedAnd, Suspended, type SuspendedFiberState } from "@sekhmet/effect/fiber-state/mini";
 *
 * const suspendedState: SuspendedFiberState<number, string> = { cancellation: undefined, finalizers: [] };
 *
 * const held: FiberState<void, number, string> = Suspended(suspendedState);
 *
 * assertEquals(isSuspendedAnd(held, (state) => state === suspendedState), true);
 * assertEquals(isSuspendedAnd(held, () => false), false);
 * ```
 */
export function isSuspendedAnd<I, T, E>(
	self: Enum<Isolate<FiberStateVariants<I, T, E>, "Suspended">> &
		FiberState<I, T, E>,
	predicate: (state: SuspendedFiberState<T, E>) => boolean,
): boolean;
/**
 * Checks whether a fiber state is `Suspended`, with the suspended fiber's record satisfying a
 * predicate, narrowing the variant when it is: the form for a fiber state
 * not yet narrowed to `Suspended`.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param self The fiber state to check
 * @param predicate Tests the suspended fiber's record
 * @returns Whether it is `Suspended` and the predicate holds
 */
export function isSuspendedAnd<I, T, E>(
	self: FiberState<I, T, E>,
	predicate: (state: SuspendedFiberState<T, E>) => boolean,
): self is Enum<Isolate<FiberStateVariants<I, T, E>, "Suspended">> &
	FiberState<I, T, E>;
export function isSuspendedAnd<I, T, E>(
	self: FiberState<I, T, E>,
	predicate: (state: SuspendedFiberState<T, E>) => boolean,
): boolean {
	return isolateAnd(self, "Suspended", predicate);
}

/**
 * Checks whether a fiber state is `Complete`: the fiber finished with its result.
 *
 * Narrows the variant, so the fiber's result can be read directly.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param self The fiber state to check
 * @returns Whether it is `Complete`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import type { FiberResult } from "@sekhmet/effect/fiber-error/mini";
 * import { Success } from "@sekhmet/effect/effect/mini";
 * import { Complete, type FiberState, isComplete, Queued, type QueuedFiberState } from "@sekhmet/effect/fiber-state/mini";
 *
 * const result: FiberResult<number, string> = Ok(1);
 * const queuedState: QueuedFiberState<void, number, string> = { effect: Success(1), finalizers: [] };
 *
 * const held: FiberState<void, number, string> = Complete(result);
 * const other: FiberState<void, number, string> = Queued(queuedState);
 *
 * assertEquals(isComplete(held), true);
 * assertEquals(isComplete(other), false);
 * ```
 */
export function isComplete<I, T, E>(
	self: FiberState<I, T, E>,
): self is Enum<Isolate<FiberStateVariants<I, T, E>, "Complete">> &
	FiberState<I, T, E> {
	return isolate(self, "Complete");
}

/**
 * Checks whether a fiber state is `Complete`, with the fiber's result satisfying a
 * predicate.
 *
 * On a fiber state already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param self The fiber state to check
 * @param predicate Tests the fiber's result
 * @returns Whether it is `Complete` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isOkAnd, Ok } from "@sekhmet/enum/result/mini";
 * import type { FiberResult } from "@sekhmet/effect/fiber-error/mini";
 * import { Complete, type FiberState, isCompleteAnd } from "@sekhmet/effect/fiber-state/mini";
 *
 * const result: FiberResult<number, string> = Ok(1);
 *
 * const held: FiberState<void, number, string> = Complete(result);
 *
 * assertEquals(isCompleteAnd(held, (ended) => isOkAnd(ended, (n) => n === 1)), true);
 * assertEquals(isCompleteAnd(held, () => false), false);
 * ```
 */
export function isCompleteAnd<I, T, E>(
	self: Enum<Isolate<FiberStateVariants<I, T, E>, "Complete">> &
		FiberState<I, T, E>,
	predicate: (result: Result<T, FiberError<E>>) => boolean,
): boolean;
/**
 * Checks whether a fiber state is `Complete`, with the fiber's result satisfying a
 * predicate, narrowing the variant when it is: the form for a fiber state
 * not yet narrowed to `Complete`.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param self The fiber state to check
 * @param predicate Tests the fiber's result
 * @returns Whether it is `Complete` and the predicate holds
 */
export function isCompleteAnd<I, T, E>(
	self: FiberState<I, T, E>,
	predicate: (result: Result<T, FiberError<E>>) => boolean,
): self is Enum<Isolate<FiberStateVariants<I, T, E>, "Complete">> &
	FiberState<I, T, E>;
export function isCompleteAnd<I, T, E>(
	self: FiberState<I, T, E>,
	predicate: (result: Result<T, FiberError<E>>) => boolean,
): boolean {
	return isolateAnd(self, "Complete", predicate);
}
