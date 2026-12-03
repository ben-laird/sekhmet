/**
 * Concurrent operations bridging Effect and Fiber.
 *
 * This module owns the functions that require knowledge of both the Effect
 * and Fiber abstractions. Keeping them here breaks the circular dependency
 * that would otherwise exist between `effect/mini` and `fiber/mini`. They are
 * the mini functions, which those two export; `@sekhmet/effect/concurrency`
 * hands out main values.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini/exit";
import { None } from "@sekhmet/enum/option/mini/core";
import { inspect as inspectOption } from "@sekhmet/enum/option/mini/transform";
import { state } from "@sekhmet/enum/option-slot/mini/accessors";
import { optionSlot } from "@sekhmet/enum/option-slot/mini/core";
import { insert } from "@sekhmet/enum/option-slot/mini/mutation";
import { Err, Ok } from "@sekhmet/enum/result/mini";
import { Async, Deferred, Ready } from "../continuation/mini/core.ts";
import { Effect } from "../effect/mini/effect.ts";
import { map } from "../effect/mini/operations.ts";
import { ExceptionOccurred, Failed } from "../effect-error/mini/core.ts";
import { cancel, type Fiber, join } from "../fiber/mini/fiber.ts";
import type { FiberError } from "../fiber-error/mini/core.ts";
import { awaitResult } from "./await-result.ts";

/**
 * Runs two effects concurrently using fibers and combines their results into a tuple.
 * If either effect fails, the other is cancelled and the error is propagated.
 *
 * @template I - Input type
 * @template T - First effect success type
 * @template E - Error type (shared by both effects)
 * @template U - Second effect success type
 * @param self - The first effect
 * @param other - The second effect to run in parallel
 * @returns A new effect that succeeds with a tuple of both results
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Success, zip } from "@sekhmet/effect/effect/mini";
 * import { fork, join } from "@sekhmet/effect/fiber/mini";
 * import { Runtime } from "@sekhmet/effect/runtime";
 * import { Scheduler, sync } from "@sekhmet/effect/scheduler";
 * import { Ok } from "@sekhmet/enum/result/mini";
 *
 * const both = zip(Success("Ada"), Success(["first post"]));
 *
 * const runtime = new Runtime({
 *   input: undefined,
 *   config: { scheduler: new Scheduler({ schedule: sync() }) },
 * });
 * const results: unknown[] = [];
 * join(fork(runtime, both), (result) => results.push(result));
 * assertEquals(results, [Ok(["Ada", ["first post"]])]);
 * ```
 */
export function zip<I, T, E, U>(
	self: Effect<I, T, E>,
	other: Effect<I, U, E>,
): Effect<I, [left: T, right: U], E> {
	return new Effect((input, ctx) => {
		return Deferred(() => {
			const selfFiber = ctx.fork(self, input);
			const otherFiber = ctx.fork(other, input);

			return Async((resolve) => {
				const left = optionSlot<T>(None());
				const right = optionSlot<U>(None());
				let settled = false;

				join(selfFiber, (result) => {
					match(result)({
						Ok: (leftValue) => {
							insert(left, leftValue);

							inspectOption(state(right), (rightValue) => {
								if (settled) return;
								settled = true;

								resolve(Ready(Ok([leftValue, rightValue])));
							});
						},
						Err: fail,
					});
				});
				join(otherFiber, (result) => {
					match(result)({
						Ok: (rightValue) => {
							insert(right, rightValue);

							inspectOption(state(left), (leftValue) => {
								if (settled) return;
								settled = true;

								resolve(Ready(Ok([leftValue, rightValue])));
							});
						},
						Err: fail,
					});
				});

				return () => {
					cancel(selfFiber);
					cancel(otherFiber);
				};

				function fail(fiberError: FiberError<E>): void {
					if (settled) return;
					settled = true;

					cancel(selfFiber);
					cancel(otherFiber);

					match(fiberError)({
						Failed: (error) => resolve(Ready(Err(Failed(error)))),
						Cancelled: () => {
							resolve(
								Ready(Err(ExceptionOccurred(new Error("Fiber was cancelled")))),
							);
						},
						Panicked: (exception) => {
							resolve(Ready(Err(ExceptionOccurred(exception))));
						},
					});
				}
			});
		});
	});
}

/**
 * What {@linkcode zipWith} runs an effect with, and how it combines the two
 * results.
 *
 * @template I - Input type
 * @template T - First effect success type
 * @template E - Error type (shared by both effects)
 * @template U - Second effect success type
 * @template V - Combined value type
 */
export interface ZipWithParams<I, T, E, U, V> {
	/**
	 * The second effect, run in parallel with the first.
	 */
	readonly other: Effect<I, U, E>;
	/**
	 * Combines the two results, once both effects have succeeded: it is given
	 * the pair {@linkcode zip} yields, `[left, right]` in argument order.
	 */
	readonly combine: (pair: [left: T, right: U]) => V;
}

/**
 * Runs two effects concurrently using fibers and combines their results with a
 * function: `zip`, then `map` with `combine`, which is given the pair `zip`
 * yields. If either effect fails, the other is cancelled and the error is
 * propagated; `combine` then isn't called. What it throws is captured as
 * `ExceptionOccurred`.
 *
 * @template I - Input type
 * @template T - First effect success type
 * @template E - Error type (shared by both effects)
 * @template U - Second effect success type
 * @template V - Combined value type
 * @param self - The first effect
 * @param params - The second effect, and what combines the two results
 * @returns A new effect that succeeds with the combined value
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Success, zipWith } from "@sekhmet/effect/effect/mini";
 * import { fork, join } from "@sekhmet/effect/fiber/mini";
 * import { Runtime } from "@sekhmet/effect/runtime";
 * import { Scheduler, sync } from "@sekhmet/effect/scheduler";
 * import { Ok } from "@sekhmet/enum/result/mini";
 *
 * const summary = zipWith(Success("Ada"), {
 *   other: Success(["first post", "second post"]),
 *   combine: ([name, posts]) => `${name} has ${posts.length} posts`,
 * });
 *
 * const runtime = new Runtime({
 *   input: undefined,
 *   config: { scheduler: new Scheduler({ schedule: sync() }) },
 * });
 * const results: unknown[] = [];
 * join(fork(runtime, summary), (result) => results.push(result));
 * assertEquals(results, [Ok("Ada has 2 posts")]);
 * ```
 */
export function zipWith<I, T, E, U, V>(
	self: Effect<I, T, E>,
	params: ZipWithParams<I, T, E, U, V>,
): Effect<I, V, E> {
	const { other, combine } = params;

	return map(zip(self, other), combine);
}

/**
 * Returns an effect that completes when the fiber completes, propagating the
 * fiber's result as the effect's result. It reads nothing of its input, so by
 * default it fits where any input is supplied, whatever the fiber's was.
 *
 * @template I - The fiber's input type
 * @template T - Success value type
 * @template E - Error type
 * @template WaiterI - The effect's input type, which it never reads
 * @param self - The fiber to await
 * @returns An effect that resolves with the fiber's result
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Success, map } from "@sekhmet/effect/effect/mini";
 * import { fork, join, joinEffect } from "@sekhmet/effect/fiber/mini";
 * import { Runtime } from "@sekhmet/effect/runtime";
 * import { Scheduler, sync } from "@sekhmet/effect/scheduler";
 * import { unwrap } from "@sekhmet/enum/result/mini";
 *
 * const runtime = new Runtime({
 *   input: undefined,
 *   config: { scheduler: new Scheduler({ schedule: sync() }) },
 * });
 * const fiber = fork(runtime, Success(4));
 * // An effect that waits for the fiber and continues with its value
 * const awaited = map(joinEffect(fiber), (n) => n * 10);
 *
 * const values: number[] = [];
 * join(fork(runtime, awaited), (result) => values.push(unwrap(result)));
 * assertEquals(values, [40]);
 * ```
 */
export function joinEffect<I, T, E, WaiterI = unknown>(
	self: Fiber<I, T, E>,
): Effect<WaiterI, T, FiberError<E>> {
	return new Effect(() => {
		return awaitResult<T, FiberError<E>>((finalizer) => join(self, finalizer));
	});
}
