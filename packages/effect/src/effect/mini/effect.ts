/**
 * Core Effect types and constructors.
 *
 * @module
 */

import { Err, Ok, type Result } from "@sekhmet/enum/result/mini";
import { Struct } from "@sekhmet/primordials/struct";
import type { ExecutionContext } from "@/src/runtime/runtime.ts";
import { type Continuation, Ready } from "../../continuation/mini/core.ts";
import { type EffectError, Failed } from "../../effect-error/mini/core.ts";

/**
 * Function that represents an effect computation.
 *
 * @template I - Input type
 * @template T - Success value type
 * @template E - Error type
 */
export type EffectFn<I, T, E> = (
	input: I,
	ctx: ExecutionContext,
) => EffectOutput<T, E>;

/**
 * The continuation type produced by an effect computation.
 * Wraps an {@linkcode EffectResult} in a {@linkcode Continuation} to support
 * synchronous, deferred, and asynchronous execution.
 *
 * @template T - Success value type
 * @template E - Error value type
 */
export type EffectOutput<T, E> = Continuation<EffectResult<T, E>>;

/**
 * The result type of a completed effect computation.
 * Either `Ok<T>` on success or `Err<EffectError<E>>` on failure.
 *
 * @template T - Success value type
 * @template E - Error value type
 */
export type EffectResult<T, E> = Result<T, EffectError<E>>;

/**
 * An Effect represents a computation that takes input I, may succeed with value T,
 * or fail with error E. Effects are composable and can be synchronous or asynchronous.
 *
 * @template I - Input type
 * @template T - Success value type
 * @template E - Error type
 */
export class Effect<in I, out T, out E> extends Struct<EffectFn<I, T, E>> {}

/**
 * Creates an effect that immediately succeeds with the given value. It reads
 * nothing of its input, so by default it fits where any input is supplied.
 *
 * @template T - Success value type
 * @template E - Error type, which it never fails with
 * @template I - Input type, which it never reads
 * @param value - The success value
 * @returns An effect that produces the success value
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Success } from "@sekhmet/effect/effect/mini";
 * import { fork, join } from "@sekhmet/effect/fiber/mini";
 * import { Runtime } from "@sekhmet/effect/runtime";
 * import { Scheduler, sync } from "@sekhmet/effect/scheduler";
 * import { Ok } from "@sekhmet/enum/result/mini";
 *
 * const runtime = new Runtime({
 *   input: undefined,
 *   config: { scheduler: new Scheduler({ schedule: sync() }) },
 * });
 * const results: unknown[] = [];
 * join(fork(runtime, Success(42)), (result) => results.push(result));
 * assertEquals(results, [Ok(42)]);
 * ```
 */
export function Success<T = unknown, E = never, I = unknown>(
	value: T,
): Effect<I, T, E> {
	return new Effect(() => Ready(Ok(value)));
}

/**
 * Creates an effect that immediately fails with the given error. It reads
 * nothing of its input, so by default it fits where any input is supplied.
 *
 * @template T - Success value type, which it never succeeds with
 * @template E - Error type
 * @template I - Input type, which it never reads
 * @param error - The error value
 * @returns An effect that produces the error
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Failure } from "@sekhmet/effect/effect/mini";
 * import { fork, join } from "@sekhmet/effect/fiber/mini";
 * import { Failed } from "@sekhmet/effect/fiber-error/mini";
 * import { Runtime } from "@sekhmet/effect/runtime";
 * import { Scheduler, sync } from "@sekhmet/effect/scheduler";
 * import { Err } from "@sekhmet/enum/result/mini";
 *
 * const runtime = new Runtime({
 *   input: undefined,
 *   config: { scheduler: new Scheduler({ schedule: sync() }) },
 * });
 * const results: unknown[] = [];
 * join(fork(runtime, Failure("something went wrong")), (result) => results.push(result));
 * assertEquals(results, [Err(Failed("something went wrong"))]);
 * ```
 */
export function Failure<T = never, E = unknown, I = unknown>(
	error: E,
): Effect<I, T, E> {
	return new Effect(() => Ready(Err(Failed(error))));
}
