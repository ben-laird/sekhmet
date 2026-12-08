/**
 * Reading a fiber state as an `Option`: `queued`, `running`, `suspended` and `complete`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type { Result } from "@sekhmet/enum/result/mini";
import type { FiberError } from "../../fiber-error/mini/core.ts";
import type {
	FiberState,
	QueuedFiberState,
	RunningFiberState,
	SuspendedFiberState,
} from "./core.ts";

/**
 * The queued fiber's record, if it is `Queued`: `Some` of it for `Queued`, else `None`.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param self The value to read
 * @returns `Some(state)` for `Queued`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Success } from "@sekhmet/effect/effect/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Ready } from "@sekhmet/effect/continuation/mini";
 * import { type FiberState, Queued, queued, type QueuedFiberState, Running, type RunningFiberState } from "@sekhmet/effect/fiber-state/mini";
 *
 * const queuedState: QueuedFiberState<void, number, string> = { effect: Success(1), finalizers: [] };
 * const runningState: RunningFiberState<number, string> = { currentOutput: Ready(Ok(1)), finalizers: [] };
 *
 * const held: FiberState<void, number, string> = Queued(queuedState);
 * const other: FiberState<void, number, string> = Running(runningState);
 *
 * assertEquals(unwrap(queued(held)), queuedState);
 * assertEquals(isNone(queued(other)), true);
 * ```
 */
export function queued<I, T, E>(
	self: FiberState<I, T, E>,
): Option<QueuedFiberState<I, T, E>> {
	return match(self)({
		Queued: (value) => Some(value),
		Running: () => None<QueuedFiberState<I, T, E>>(),
		Suspended: () => None<QueuedFiberState<I, T, E>>(),
		Complete: () => None<QueuedFiberState<I, T, E>>(),
	});
}

/**
 * The running fiber's record, if it is `Running`: `Some` of it for `Running`, else `None`.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param self The value to read
 * @returns `Some(state)` for `Running`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Ready } from "@sekhmet/effect/continuation/mini";
 * import { type FiberState, Running, running, type RunningFiberState, Suspended, type SuspendedFiberState } from "@sekhmet/effect/fiber-state/mini";
 *
 * const runningState: RunningFiberState<number, string> = { currentOutput: Ready(Ok(1)), finalizers: [] };
 * const suspendedState: SuspendedFiberState<number, string> = { cancellation: undefined, finalizers: [] };
 *
 * const held: FiberState<void, number, string> = Running(runningState);
 * const other: FiberState<void, number, string> = Suspended(suspendedState);
 *
 * assertEquals(unwrap(running(held)), runningState);
 * assertEquals(isNone(running(other)), true);
 * ```
 */
export function running<I, T, E>(
	self: FiberState<I, T, E>,
): Option<RunningFiberState<T, E>> {
	return match(self)({
		Queued: () => None<RunningFiberState<T, E>>(),
		Running: (value) => Some(value),
		Suspended: () => None<RunningFiberState<T, E>>(),
		Complete: () => None<RunningFiberState<T, E>>(),
	});
}

/**
 * The suspended fiber's record, if it is `Suspended`: `Some` of it for `Suspended`, else `None`.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param self The value to read
 * @returns `Some(state)` for `Suspended`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import type { FiberResult } from "@sekhmet/effect/fiber-error/mini";
 * import { Complete, type FiberState, Suspended, suspended, type SuspendedFiberState } from "@sekhmet/effect/fiber-state/mini";
 *
 * const suspendedState: SuspendedFiberState<number, string> = { cancellation: undefined, finalizers: [] };
 * const result: FiberResult<number, string> = Ok(1);
 *
 * const held: FiberState<void, number, string> = Suspended(suspendedState);
 * const other: FiberState<void, number, string> = Complete(result);
 *
 * assertEquals(unwrap(suspended(held)), suspendedState);
 * assertEquals(isNone(suspended(other)), true);
 * ```
 */
export function suspended<I, T, E>(
	self: FiberState<I, T, E>,
): Option<SuspendedFiberState<T, E>> {
	return match(self)({
		Queued: () => None<SuspendedFiberState<T, E>>(),
		Running: () => None<SuspendedFiberState<T, E>>(),
		Suspended: (value) => Some(value),
		Complete: () => None<SuspendedFiberState<T, E>>(),
	});
}

/**
 * The fiber's result, if it is `Complete`: `Some` of it for `Complete`, else `None`.
 *
 * @template I The input type
 * @template T The success value type
 * @template E The error type
 * @param self The value to read
 * @returns `Some(result)` for `Complete`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, isSomeAnd } from "@sekhmet/enum/option/mini";
 * import { isOkAnd, Ok } from "@sekhmet/enum/result/mini";
 * import type { FiberResult } from "@sekhmet/effect/fiber-error/mini";
 * import { Success } from "@sekhmet/effect/effect/mini";
 * import { Complete, complete, type FiberState, Queued, type QueuedFiberState } from "@sekhmet/effect/fiber-state/mini";
 *
 * const result: FiberResult<number, string> = Ok(1);
 * const queuedState: QueuedFiberState<void, number, string> = { effect: Success(1), finalizers: [] };
 *
 * const held: FiberState<void, number, string> = Complete(result);
 * const other: FiberState<void, number, string> = Queued(queuedState);
 *
 * assertEquals(isSomeAnd(complete(held), (ended) => isOkAnd(ended, (n) => n === 1)), true);
 * assertEquals(isNone(complete(other)), true);
 * ```
 */
export function complete<I, T, E>(
	self: FiberState<I, T, E>,
): Option<Result<T, FiberError<E>>> {
	return match(self)({
		Queued: () => None<Result<T, FiberError<E>>>(),
		Running: () => None<Result<T, FiberError<E>>>(),
		Suspended: () => None<Result<T, FiberError<E>>>(),
		Complete: (value) => Some(value),
	});
}
