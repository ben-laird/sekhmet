/**
 * A fiber's result as an `@sekhmet/vow` `Vow`, so a test can poll it, chain
 * it or wait for it like any other sekhmet value.
 *
 * @module
 */

import type { Fiber } from "@sekhmet/effect/fiber";
import { FiberError } from "@sekhmet/effect/fiber-error";
import { Result } from "@sekhmet/enum/result";
import { type Vow, vowWithResolver } from "@sekhmet/vow";

/**
 * Joins `fiber` and returns a vow of its result, as main values: a main
 * `Result` whose error is a main `FiberError`. The vow resolves inside the
 * call that completes the fiber, so it is resolved at once for a fiber that
 * has already completed, and stays pending while the fiber runs.
 *
 * The join is one of the fiber's finalizers: a vow dependent that throws
 * while the fiber completes is logged by the fiber, never thrown to the
 * test.
 *
 * @param fiber The fiber to join
 * @returns A vow of the fiber's result
 *
 * @example
 * ```ts ignore
 * const fiber = fork(effectRuntime(sync()), Success(42));
 *
 * assertEquals(
 * 	fiberToVow(fiber).poll().expectReady("a sync fiber should be done"),
 * 	Ok(42),
 * 	"the fiber should succeed with its value",
 * );
 * ```
 */
export function fiberToVow<I, T, E>(
	fiber: Fiber<I, T, E>,
): Vow<Result<T, FiberError<E>>> {
	const { vow, resolve } = vowWithResolver<Result<T, FiberError<E>>>();
	fiber.join((result) => {
		resolve(
			Result.fromMini(result).mapErr((error) => FiberError.fromMini(error)),
		);
	});
	return vow;
}
