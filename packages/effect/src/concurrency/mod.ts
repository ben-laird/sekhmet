/**
 * Concurrent effect operations that hand out main values: `zip`, `zipWith` and
 * `joinEffect` return a main `Effect`, and `joinEffect`'s fails with a main
 * `FiberError`. `@sekhmet/effect/effect/mini` and
 * `@sekhmet/effect/fiber/mini` hold the mini ones, as does this feature's own
 * file, `@sekhmet/effect/concurrency/concurrency`.
 *
 * @module
 */

import { Effect } from "../effect/main/mod.ts";
import type { Effect as MiniEffect } from "../effect/mini/effect.ts";
import { Fiber } from "../fiber/main/mod.ts";
import type { Fiber as MiniFiber } from "../fiber/mini/fiber.ts";
import type { FiberError } from "../fiber-error/main/mod.ts";
import { awaitResult } from "./await-result.ts";
import type { ZipWithParams } from "./concurrency.ts";
import * as mini from "./concurrency.ts";

export type { ZipWithParams };

/**
 * What main's `joinEffect` returns: an effect that waits for a fiber, succeeds
 * with its value, and fails with its whole main `FiberError`. It reads nothing
 * of its input, so by default it fits where any input is supplied.
 *
 * @template T - The fiber's success value type
 * @template E - The fiber's typed error
 * @template WaiterI - The effect's input type, which it never reads
 */
export type JoinedEffect<T, E, WaiterI = unknown> = Effect<
	WaiterI,
	T,
	FiberError<E>
>;

/**
 * Runs two effects concurrently using fibers and combines their results into a
 * tuple. If either effect fails, the other is cancelled and the error is
 * propagated. The same as main `Effect`'s `zip` method.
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
 * import { zip } from "@sekhmet/effect/concurrency";
 * import { Success } from "@sekhmet/effect/effect";
 * import { fork } from "@sekhmet/effect/fiber";
 * import { Runtime } from "@sekhmet/effect/runtime";
 * import { Scheduler, sync } from "@sekhmet/effect/scheduler";
 * import { Ok } from "@sekhmet/enum/result";
 *
 * const both = zip(Success("Ada"), Success(["first post"]));
 *
 * const runtime = new Runtime({
 * 	input: undefined,
 * 	config: { scheduler: new Scheduler({ schedule: sync() }) },
 * });
 * const results: unknown[] = [];
 * fork(runtime, both).join((result) => results.push(result));
 * assertEquals(results, [Ok(["Ada", ["first post"]])]);
 * ```
 */
export function zip<I, T, E, U>(
	self: MiniEffect<I, T, E>,
	other: MiniEffect<I, U, E>,
): Effect<I, [left: T, right: U], E> {
	return Effect.fromMini(mini.zip(self, other));
}

/**
 * Runs two effects concurrently using fibers and combines their results with a
 * function: `zip`, then `map` with `combine`, which is given the pair `zip`
 * yields. If either effect fails, the other is cancelled and the error is
 * propagated; `combine` then isn't called. What it throws is captured as
 * `ExceptionOccurred`. The same as main `Effect`'s `zipWith` method, and it
 * takes the same steps as mini's.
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
 * import { zipWith } from "@sekhmet/effect/concurrency";
 * import { Success } from "@sekhmet/effect/effect";
 * import { fork } from "@sekhmet/effect/fiber";
 * import { Runtime } from "@sekhmet/effect/runtime";
 * import { Scheduler, sync } from "@sekhmet/effect/scheduler";
 * import { Ok } from "@sekhmet/enum/result";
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
 * fork(runtime, summary).join((result) => results.push(result));
 * assertEquals(results, [Ok("Ada has 2 posts")]);
 * ```
 */
export function zipWith<I, T, E, U, V>(
	self: MiniEffect<I, T, E>,
	params: ZipWithParams<I, T, E, U, V>,
): Effect<I, V, E> {
	return Effect.fromMini(mini.zipWith(self, params));
}

/**
 * Returns an effect that completes when the fiber completes, propagating the
 * fiber's result as the effect's result. It reads nothing of its input, so by
 * default it fits where any input is supplied, whatever the fiber's was. It
 * takes the same steps as mini's.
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
 * import { joinEffect } from "@sekhmet/effect/concurrency";
 * import { Failure } from "@sekhmet/effect/effect";
 * import { fork } from "@sekhmet/effect/fiber";
 * import { Runtime } from "@sekhmet/effect/runtime";
 * import { Scheduler, sync } from "@sekhmet/effect/scheduler";
 * import { Ok } from "@sekhmet/enum/result";
 *
 * const runtime = new Runtime({
 * 	input: undefined,
 * 	config: { scheduler: new Scheduler({ schedule: sync() }) },
 * });
 * const fiber = fork(runtime, Failure("offline"));
 * // An effect that waits for the fiber and reads the main FiberError
 * const reason = joinEffect(fiber).mapOrElse({
 * 	Ok: () => "fine",
 * 	Err: (error) => error.unwrapFailedOr("a bug"),
 * });
 *
 * const results: unknown[] = [];
 * fork(runtime, reason).join((result) => results.push(result));
 * assertEquals(results, [Ok("offline")]);
 * ```
 */
export function joinEffect<I, T, E, WaiterI = unknown>(
	self: MiniFiber<I, T, E>,
): JoinedEffect<T, E, WaiterI> {
	return new Effect(() => {
		return awaitResult<T, FiberError<E>>((finalizer) => {
			Fiber.fromMini(self).join(finalizer);
		});
	});
}
