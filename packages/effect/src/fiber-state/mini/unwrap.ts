/**
 * Getting a value out of a fiber state: for `Queued`, `Running`, `Suspended` and `Complete`, `expect…` and
 * `unwrap…` return what it holds and panic otherwise, and `unwrap…Or` and
 * `unwrap…OrElse` take a fallback.
 *
 * @module
 */

import { assertIsolated, match, union } from "@sekhmet/enum/core/mini";
import type { Result } from "@sekhmet/enum/result/mini";
import type { FiberError } from "../../fiber-error/mini/core.ts";
import type {
	FiberState,
	QueuedFiberState,
	RunningFiberState,
	SuspendedFiberState,
} from "./core.ts";

/**
 * Returns the queued fiber's record of `Queued`, or panics with `message` otherwise.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param self The value to unwrap
 * @param message The panic's message if it is not `Queued`
 * @returns The queued fiber's record
 * @throws {Panic} `Panic (enum/UnexpectedVariant)`, with `message`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/panic";
 * import { Success } from "@sekhmet/effect/effect/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Ready } from "@sekhmet/effect/continuation/mini";
 * import { expectQueued, type FiberState, Queued, type QueuedFiberState, Running, type RunningFiberState } from "@sekhmet/effect/fiber-state/mini";
 *
 * const queuedState: QueuedFiberState<void, number, string> = { effect: Success(1), finalizers: [] };
 * const runningState: RunningFiberState<number, string> = { currentOutput: Ready(Ok(1)), finalizers: [] };
 *
 * const held: FiberState<void, number, string> = Queued(queuedState);
 * const other: FiberState<void, number, string> = Running(runningState);
 *
 * assertEquals(expectQueued(held, "must be Queued"), queuedState);
 * assertThrows(() => expectQueued(other, "must be Queued"), Panic, "must be Queued");
 * ```
 */
export function expectQueued<I, T, E>(
	self: FiberState<I, T, E>,
	message: string,
): QueuedFiberState<I, T, E> {
	assertIsolated(self, "Queued", message);

	return union(self);
}

/**
 * Returns the queued fiber's record of `Queued`, or panics otherwise. Prefer
 * {@linkcode expectQueued}, whose message says why it should be `Queued`.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param self The value to unwrap
 * @returns The queued fiber's record
 * @throws {Panic} `Panic (enum/UnexpectedVariant)`, with the message `FiberState unwrapQueued failed!`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/panic";
 * import { Success } from "@sekhmet/effect/effect/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Ready } from "@sekhmet/effect/continuation/mini";
 * import { type FiberState, Queued, type QueuedFiberState, Running, type RunningFiberState, unwrapQueued } from "@sekhmet/effect/fiber-state/mini";
 *
 * const queuedState: QueuedFiberState<void, number, string> = { effect: Success(1), finalizers: [] };
 * const runningState: RunningFiberState<number, string> = { currentOutput: Ready(Ok(1)), finalizers: [] };
 *
 * const held: FiberState<void, number, string> = Queued(queuedState);
 * const other: FiberState<void, number, string> = Running(runningState);
 *
 * assertEquals(unwrapQueued(held), queuedState);
 * assertThrows(() => unwrapQueued(other), Panic, "FiberState unwrapQueued failed!");
 * ```
 */
export function unwrapQueued<I, T, E>(
	self: FiberState<I, T, E>,
): QueuedFiberState<I, T, E> {
	return expectQueued(self, "FiberState unwrapQueued failed!");
}

/**
 * Returns the queued fiber's record of `Queued`, or `fallback` otherwise.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param self The value to unwrap
 * @param fallback What to return if it is not `Queued`
 * @returns The queued fiber's record, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Success } from "@sekhmet/effect/effect/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Ready } from "@sekhmet/effect/continuation/mini";
 * import { type FiberState, Queued, type QueuedFiberState, Running, type RunningFiberState, unwrapQueuedOr } from "@sekhmet/effect/fiber-state/mini";
 *
 * const queuedState: QueuedFiberState<void, number, string> = { effect: Success(1), finalizers: [] };
 * const runningState: RunningFiberState<number, string> = { currentOutput: Ready(Ok(1)), finalizers: [] };
 *
 * const held: FiberState<void, number, string> = Queued(queuedState);
 * const other: FiberState<void, number, string> = Running(runningState);
 *
 * assertEquals(unwrapQueuedOr(held, { effect: Success(2), finalizers: [] }), queuedState);
 * assertEquals(unwrapQueuedOr(other, queuedState), queuedState);
 * ```
 */
export function unwrapQueuedOr<I, T, E>(
	self: FiberState<I, T, E>,
	fallback: QueuedFiberState<I, T, E>,
): QueuedFiberState<I, T, E> {
	return match(self)({
		Queued: (value) => value,
		Running: () => fallback,
		Suspended: () => fallback,
		Complete: () => fallback,
	});
}

/**
 * Returns the queued fiber's record of `Queued`, or computes one from the value otherwise.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param self The value to unwrap
 * @param fallback Computes the result from the value, if it is not `Queued`
 * @returns The queued fiber's record, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Success } from "@sekhmet/effect/effect/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Ready } from "@sekhmet/effect/continuation/mini";
 * import { type FiberState, Queued, type QueuedFiberState, Running, type RunningFiberState, unwrapQueuedOrElse } from "@sekhmet/effect/fiber-state/mini";
 *
 * const queuedState: QueuedFiberState<void, number, string> = { effect: Success(1), finalizers: [] };
 * const runningState: RunningFiberState<number, string> = { currentOutput: Ready(Ok(1)), finalizers: [] };
 *
 * const held: FiberState<void, number, string> = Queued(queuedState);
 * const other: FiberState<void, number, string> = Running(runningState);
 *
 * assertEquals(unwrapQueuedOrElse(held, () => ({ effect: Success(2), finalizers: [] })), queuedState);
 * assertEquals(unwrapQueuedOrElse(other, () => queuedState), queuedState);
 * ```
 */
export function unwrapQueuedOrElse<I, T, E>(
	self: FiberState<I, T, E>,
	fallback: (other: FiberState<I, T, E>) => QueuedFiberState<I, T, E>,
): QueuedFiberState<I, T, E> {
	return match(self)({
		Queued: (value) => value,
		Running: () => fallback(self),
		Suspended: () => fallback(self),
		Complete: () => fallback(self),
	});
}

/**
 * Returns the running fiber's record of `Running`, or panics with `message` otherwise.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param self The value to unwrap
 * @param message The panic's message if it is not `Running`
 * @returns The running fiber's record
 * @throws {Panic} `Panic (enum/UnexpectedVariant)`, with `message`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/panic";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Ready } from "@sekhmet/effect/continuation/mini";
 * import { expectRunning, type FiberState, Running, type RunningFiberState, Suspended, type SuspendedFiberState } from "@sekhmet/effect/fiber-state/mini";
 *
 * const runningState: RunningFiberState<number, string> = { currentOutput: Ready(Ok(1)), finalizers: [] };
 * const suspendedState: SuspendedFiberState<number, string> = { cancellation: undefined, finalizers: [] };
 *
 * const held: FiberState<void, number, string> = Running(runningState);
 * const other: FiberState<void, number, string> = Suspended(suspendedState);
 *
 * assertEquals(expectRunning(held, "must be Running"), runningState);
 * assertThrows(() => expectRunning(other, "must be Running"), Panic, "must be Running");
 * ```
 */
export function expectRunning<I, T, E>(
	self: FiberState<I, T, E>,
	message: string,
): RunningFiberState<T, E> {
	assertIsolated(self, "Running", message);

	return union(self);
}

/**
 * Returns the running fiber's record of `Running`, or panics otherwise. Prefer
 * {@linkcode expectRunning}, whose message says why it should be `Running`.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param self The value to unwrap
 * @returns The running fiber's record
 * @throws {Panic} `Panic (enum/UnexpectedVariant)`, with the message `FiberState unwrapRunning failed!`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/panic";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Ready } from "@sekhmet/effect/continuation/mini";
 * import { type FiberState, Running, type RunningFiberState, Suspended, type SuspendedFiberState, unwrapRunning } from "@sekhmet/effect/fiber-state/mini";
 *
 * const runningState: RunningFiberState<number, string> = { currentOutput: Ready(Ok(1)), finalizers: [] };
 * const suspendedState: SuspendedFiberState<number, string> = { cancellation: undefined, finalizers: [] };
 *
 * const held: FiberState<void, number, string> = Running(runningState);
 * const other: FiberState<void, number, string> = Suspended(suspendedState);
 *
 * assertEquals(unwrapRunning(held), runningState);
 * assertThrows(() => unwrapRunning(other), Panic, "FiberState unwrapRunning failed!");
 * ```
 */
export function unwrapRunning<I, T, E>(
	self: FiberState<I, T, E>,
): RunningFiberState<T, E> {
	return expectRunning(self, "FiberState unwrapRunning failed!");
}

/**
 * Returns the running fiber's record of `Running`, or `fallback` otherwise.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param self The value to unwrap
 * @param fallback What to return if it is not `Running`
 * @returns The running fiber's record, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Ready } from "@sekhmet/effect/continuation/mini";
 * import { type FiberState, Running, type RunningFiberState, Suspended, type SuspendedFiberState, unwrapRunningOr } from "@sekhmet/effect/fiber-state/mini";
 *
 * const runningState: RunningFiberState<number, string> = { currentOutput: Ready(Ok(1)), finalizers: [] };
 * const suspendedState: SuspendedFiberState<number, string> = { cancellation: undefined, finalizers: [] };
 *
 * const held: FiberState<void, number, string> = Running(runningState);
 * const other: FiberState<void, number, string> = Suspended(suspendedState);
 *
 * assertEquals(unwrapRunningOr(held, { currentOutput: Ready(Ok(2)), finalizers: [] }), runningState);
 * assertEquals(unwrapRunningOr(other, runningState), runningState);
 * ```
 */
export function unwrapRunningOr<I, T, E>(
	self: FiberState<I, T, E>,
	fallback: RunningFiberState<T, E>,
): RunningFiberState<T, E> {
	return match(self)({
		Queued: () => fallback,
		Running: (value) => value,
		Suspended: () => fallback,
		Complete: () => fallback,
	});
}

/**
 * Returns the running fiber's record of `Running`, or computes one from the value otherwise.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param self The value to unwrap
 * @param fallback Computes the result from the value, if it is not `Running`
 * @returns The running fiber's record, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Ready } from "@sekhmet/effect/continuation/mini";
 * import { type FiberState, Running, type RunningFiberState, Suspended, type SuspendedFiberState, unwrapRunningOrElse } from "@sekhmet/effect/fiber-state/mini";
 *
 * const runningState: RunningFiberState<number, string> = { currentOutput: Ready(Ok(1)), finalizers: [] };
 * const suspendedState: SuspendedFiberState<number, string> = { cancellation: undefined, finalizers: [] };
 *
 * const held: FiberState<void, number, string> = Running(runningState);
 * const other: FiberState<void, number, string> = Suspended(suspendedState);
 *
 * assertEquals(unwrapRunningOrElse(held, () => ({ currentOutput: Ready(Ok(2)), finalizers: [] })), runningState);
 * assertEquals(unwrapRunningOrElse(other, () => runningState), runningState);
 * ```
 */
export function unwrapRunningOrElse<I, T, E>(
	self: FiberState<I, T, E>,
	fallback: (other: FiberState<I, T, E>) => RunningFiberState<T, E>,
): RunningFiberState<T, E> {
	return match(self)({
		Queued: () => fallback(self),
		Running: (value) => value,
		Suspended: () => fallback(self),
		Complete: () => fallback(self),
	});
}

/**
 * Returns the suspended fiber's record of `Suspended`, or panics with `message` otherwise.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param self The value to unwrap
 * @param message The panic's message if it is not `Suspended`
 * @returns The suspended fiber's record
 * @throws {Panic} `Panic (enum/UnexpectedVariant)`, with `message`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/panic";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import type { FiberResult } from "@sekhmet/effect/fiber-error/mini";
 * import { Complete, expectSuspended, type FiberState, Suspended, type SuspendedFiberState } from "@sekhmet/effect/fiber-state/mini";
 *
 * const suspendedState: SuspendedFiberState<number, string> = { cancellation: undefined, finalizers: [] };
 * const result: FiberResult<number, string> = Ok(1);
 *
 * const held: FiberState<void, number, string> = Suspended(suspendedState);
 * const other: FiberState<void, number, string> = Complete(result);
 *
 * assertEquals(expectSuspended(held, "must be Suspended"), suspendedState);
 * assertThrows(() => expectSuspended(other, "must be Suspended"), Panic, "must be Suspended");
 * ```
 */
export function expectSuspended<I, T, E>(
	self: FiberState<I, T, E>,
	message: string,
): SuspendedFiberState<T, E> {
	assertIsolated(self, "Suspended", message);

	return union(self);
}

/**
 * Returns the suspended fiber's record of `Suspended`, or panics otherwise. Prefer
 * {@linkcode expectSuspended}, whose message says why it should be `Suspended`.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param self The value to unwrap
 * @returns The suspended fiber's record
 * @throws {Panic} `Panic (enum/UnexpectedVariant)`, with the message `FiberState unwrapSuspended failed!`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/panic";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import type { FiberResult } from "@sekhmet/effect/fiber-error/mini";
 * import { Complete, type FiberState, Suspended, type SuspendedFiberState, unwrapSuspended } from "@sekhmet/effect/fiber-state/mini";
 *
 * const suspendedState: SuspendedFiberState<number, string> = { cancellation: undefined, finalizers: [] };
 * const result: FiberResult<number, string> = Ok(1);
 *
 * const held: FiberState<void, number, string> = Suspended(suspendedState);
 * const other: FiberState<void, number, string> = Complete(result);
 *
 * assertEquals(unwrapSuspended(held), suspendedState);
 * assertThrows(() => unwrapSuspended(other), Panic, "FiberState unwrapSuspended failed!");
 * ```
 */
export function unwrapSuspended<I, T, E>(
	self: FiberState<I, T, E>,
): SuspendedFiberState<T, E> {
	return expectSuspended(self, "FiberState unwrapSuspended failed!");
}

/**
 * Returns the suspended fiber's record of `Suspended`, or `fallback` otherwise.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param self The value to unwrap
 * @param fallback What to return if it is not `Suspended`
 * @returns The suspended fiber's record, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import type { FiberResult } from "@sekhmet/effect/fiber-error/mini";
 * import { Complete, type FiberState, Suspended, type SuspendedFiberState, unwrapSuspendedOr } from "@sekhmet/effect/fiber-state/mini";
 *
 * const suspendedState: SuspendedFiberState<number, string> = { cancellation: undefined, finalizers: [] };
 * const result: FiberResult<number, string> = Ok(1);
 *
 * const held: FiberState<void, number, string> = Suspended(suspendedState);
 * const other: FiberState<void, number, string> = Complete(result);
 *
 * assertEquals(unwrapSuspendedOr(held, { cancellation: () => {}, finalizers: [] }), suspendedState);
 * assertEquals(unwrapSuspendedOr(other, suspendedState), suspendedState);
 * ```
 */
export function unwrapSuspendedOr<I, T, E>(
	self: FiberState<I, T, E>,
	fallback: SuspendedFiberState<T, E>,
): SuspendedFiberState<T, E> {
	return match(self)({
		Queued: () => fallback,
		Running: () => fallback,
		Suspended: (value) => value,
		Complete: () => fallback,
	});
}

/**
 * Returns the suspended fiber's record of `Suspended`, or computes one from the value otherwise.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param self The value to unwrap
 * @param fallback Computes the result from the value, if it is not `Suspended`
 * @returns The suspended fiber's record, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import type { FiberResult } from "@sekhmet/effect/fiber-error/mini";
 * import { Complete, type FiberState, Suspended, type SuspendedFiberState, unwrapSuspendedOrElse } from "@sekhmet/effect/fiber-state/mini";
 *
 * const suspendedState: SuspendedFiberState<number, string> = { cancellation: undefined, finalizers: [] };
 * const result: FiberResult<number, string> = Ok(1);
 *
 * const held: FiberState<void, number, string> = Suspended(suspendedState);
 * const other: FiberState<void, number, string> = Complete(result);
 *
 * assertEquals(unwrapSuspendedOrElse(held, () => ({ cancellation: () => {}, finalizers: [] })), suspendedState);
 * assertEquals(unwrapSuspendedOrElse(other, () => suspendedState), suspendedState);
 * ```
 */
export function unwrapSuspendedOrElse<I, T, E>(
	self: FiberState<I, T, E>,
	fallback: (other: FiberState<I, T, E>) => SuspendedFiberState<T, E>,
): SuspendedFiberState<T, E> {
	return match(self)({
		Queued: () => fallback(self),
		Running: () => fallback(self),
		Suspended: (value) => value,
		Complete: () => fallback(self),
	});
}

/**
 * Returns the fiber's result of `Complete`, or panics with `message` otherwise.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param self The value to unwrap
 * @param message The panic's message if it is not `Complete`
 * @returns The fiber's result
 * @throws {Panic} `Panic (enum/UnexpectedVariant)`, with `message`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/panic";
 * import { Ok, unwrap } from "@sekhmet/enum/result/mini";
 * import type { FiberResult } from "@sekhmet/effect/fiber-error/mini";
 * import { Success } from "@sekhmet/effect/effect/mini";
 * import { Complete, expectComplete, type FiberState, Queued, type QueuedFiberState } from "@sekhmet/effect/fiber-state/mini";
 *
 * const result: FiberResult<number, string> = Ok(1);
 * const queuedState: QueuedFiberState<void, number, string> = { effect: Success(1), finalizers: [] };
 *
 * const held: FiberState<void, number, string> = Complete(result);
 * const other: FiberState<void, number, string> = Queued(queuedState);
 *
 * assertEquals(unwrap(expectComplete(held, "must be Complete")), 1);
 * assertThrows(() => expectComplete(other, "must be Complete"), Panic, "must be Complete");
 * ```
 */
export function expectComplete<I, T, E>(
	self: FiberState<I, T, E>,
	message: string,
): Result<T, FiberError<E>> {
	assertIsolated(self, "Complete", message);

	return union(self);
}

/**
 * Returns the fiber's result of `Complete`, or panics otherwise. Prefer
 * {@linkcode expectComplete}, whose message says why it should be `Complete`.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param self The value to unwrap
 * @returns The fiber's result
 * @throws {Panic} `Panic (enum/UnexpectedVariant)`, with the message `FiberState unwrapComplete failed!`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/panic";
 * import { Ok, unwrap } from "@sekhmet/enum/result/mini";
 * import type { FiberResult } from "@sekhmet/effect/fiber-error/mini";
 * import { Success } from "@sekhmet/effect/effect/mini";
 * import { Complete, type FiberState, Queued, type QueuedFiberState, unwrapComplete } from "@sekhmet/effect/fiber-state/mini";
 *
 * const result: FiberResult<number, string> = Ok(1);
 * const queuedState: QueuedFiberState<void, number, string> = { effect: Success(1), finalizers: [] };
 *
 * const held: FiberState<void, number, string> = Complete(result);
 * const other: FiberState<void, number, string> = Queued(queuedState);
 *
 * assertEquals(unwrap(unwrapComplete(held)), 1);
 * assertThrows(() => unwrapComplete(other), Panic, "FiberState unwrapComplete failed!");
 * ```
 */
export function unwrapComplete<I, T, E>(
	self: FiberState<I, T, E>,
): Result<T, FiberError<E>> {
	return expectComplete(self, "FiberState unwrapComplete failed!");
}

/**
 * Returns the fiber's result of `Complete`, or `fallback` otherwise.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param self The value to unwrap
 * @param fallback What to return if it is not `Complete`
 * @returns The fiber's result, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok, unwrap } from "@sekhmet/enum/result/mini";
 * import type { FiberResult } from "@sekhmet/effect/fiber-error/mini";
 * import { Success } from "@sekhmet/effect/effect/mini";
 * import { Complete, type FiberState, Queued, type QueuedFiberState, unwrapCompleteOr } from "@sekhmet/effect/fiber-state/mini";
 *
 * const result: FiberResult<number, string> = Ok(1);
 * const queuedState: QueuedFiberState<void, number, string> = { effect: Success(1), finalizers: [] };
 *
 * const held: FiberState<void, number, string> = Complete(result);
 * const other: FiberState<void, number, string> = Queued(queuedState);
 *
 * assertEquals(unwrap(unwrapCompleteOr(held, Ok(2))), 1);
 * assertEquals(unwrap(unwrapCompleteOr(other, Ok(2))), 2);
 * ```
 */
export function unwrapCompleteOr<I, T, E>(
	self: FiberState<I, T, E>,
	fallback: Result<T, FiberError<E>>,
): Result<T, FiberError<E>> {
	return match(self)({
		Queued: () => fallback,
		Running: () => fallback,
		Suspended: () => fallback,
		Complete: (value) => value,
	});
}

/**
 * Returns the fiber's result of `Complete`, or computes one from the value otherwise.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param self The value to unwrap
 * @param fallback Computes the result from the value, if it is not `Complete`
 * @returns The fiber's result, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok, unwrap } from "@sekhmet/enum/result/mini";
 * import type { FiberResult } from "@sekhmet/effect/fiber-error/mini";
 * import { Success } from "@sekhmet/effect/effect/mini";
 * import { Complete, type FiberState, Queued, type QueuedFiberState, unwrapCompleteOrElse } from "@sekhmet/effect/fiber-state/mini";
 *
 * const result: FiberResult<number, string> = Ok(1);
 * const queuedState: QueuedFiberState<void, number, string> = { effect: Success(1), finalizers: [] };
 *
 * const held: FiberState<void, number, string> = Complete(result);
 * const other: FiberState<void, number, string> = Queued(queuedState);
 *
 * assertEquals(unwrap(unwrapCompleteOrElse(held, () => Ok(2))), 1);
 * assertEquals(unwrap(unwrapCompleteOrElse(other, () => Ok(2))), 2);
 * ```
 */
export function unwrapCompleteOrElse<I, T, E>(
	self: FiberState<I, T, E>,
	fallback: (other: FiberState<I, T, E>) => Result<T, FiberError<E>>,
): Result<T, FiberError<E>> {
	return match(self)({
		Queued: () => fallback(self),
		Running: () => fallback(self),
		Suspended: () => fallback(self),
		Complete: (value) => value,
	});
}
