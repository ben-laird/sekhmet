/**
 * Concurrent effect operations that hand out main values: `zip` and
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
import * as mini from "./concurrency.ts";

/**
 * What main's `joinEffect` returns: an effect that fails with a main
 * `FiberError`. gen-main converts the returns it can name, by adding an
 * operator; this alias keeps it from converting one that is main already.
 *
 * @template T - The fiber's success value type
 * @template E - The fiber's typed error
 */
export type JoinedEffect<T, E> = Effect<void, T, FiberError<E>>;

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
 * Returns an effect that completes when the fiber completes, propagating the
 * fiber's result as the effect's result. It takes the same steps as mini's.
 *
 * @template I - Input type
 * @template T - Success value type
 * @template E - Error type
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
export function joinEffect<I, T, E>(
	self: MiniFiber<I, T, E>,
): JoinedEffect<T, E> {
	const fiber = Fiber.fromMini(self);

	return new Effect(() => {
		return awaitResult<T, FiberError<E>>((finalizer) => fiber.join(finalizer));
	});
}
