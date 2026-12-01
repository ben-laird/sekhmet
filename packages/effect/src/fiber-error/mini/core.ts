/**
 * The {@linkcode FiberError} class and its `Failed`, `Cancelled` and `Panicked`
 * constructors.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini";
import type { Result } from "@sekhmet/enum/result/mini";

/**
 * The result type of a completed fiber.
 * Either `Ok<T>` on success or `Err<FiberError<E>>` on failure.
 *
 * It names the mini classes, in main too: a main fiber hands out a main
 * `Result` of a main `FiberError`, which fits wherever this is accepted.
 *
 * @template T - Success value type
 * @template E - Error value type
 */
export type FiberResult<T, E> = Result<T, FiberError<E>>;

/**
 * The variants of a {@linkcode FiberError}, for type-level work on them.
 *
 * @template T The typed error
 */
type Variants<T> = Split<{
	/** The fiber's effect failed with its typed error. */
	Failed: [error: T];
	/** The fiber was cancelled before it completed. */
	Cancelled: [];
	/** The fiber's effect threw: a bug, not a typed failure. */
	Panicked: [exception: unknown];
}>;

export type { Variants as FiberErrorVariants };

/**
 * How a fiber fails: `Failed(error)` with its effect's typed error,
 * `Cancelled()` when it was cancelled, or `Panicked(exception)` when its
 * effect threw.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { Cancelled, type FiberError } from "@sekhmet/effect/fiber-error/mini";
 *
 * const error: FiberError<string> = Cancelled();
 * const line = match(error)({
 * 	Failed: (cause) => `failed: ${cause}`,
 * 	Cancelled: () => "cancelled",
 * 	Panicked: (exception) => `bug: ${String(exception)}`,
 * });
 *
 * assertEquals(line, "cancelled");
 * ```
 *
 * @template T The typed error
 */
export class FiberError<T> extends Enum<Variants<T>> {}

/**
 * The fiber's effect failed with its typed error.
 *
 * @template T The typed error
 * @param error The typed error
 * @returns The `Failed` fiber error
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Failed, isFailed } from "@sekhmet/effect/fiber-error/mini";
 *
 * const error: string = "not found";
 *
 * assertEquals(isFailed(Failed(error)), true);
 * ```
 */
export function Failed<T>(error: T): FiberError<T> {
	return new FiberError<T>("Failed", error);
}

/**
 * The fiber was cancelled before it completed.
 *
 * @template T The typed error
 * @returns The `Cancelled` fiber error
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Cancelled, isCancelled } from "@sekhmet/effect/fiber-error/mini";
 *
 * assertEquals(isCancelled(Cancelled()), true);
 * ```
 */
export function Cancelled<T>(): FiberError<T> {
	return new FiberError<T>("Cancelled");
}

/**
 * The fiber's effect threw: a bug, not a typed failure.
 *
 * @template T The typed error
 * @param exception The thrown exception
 * @returns The `Panicked` fiber error
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isPanicked, Panicked } from "@sekhmet/effect/fiber-error/mini";
 *
 * const exception: unknown = new Error("boom");
 *
 * assertEquals(isPanicked(Panicked(exception)), true);
 * ```
 */
export function Panicked<T>(exception: unknown): FiberError<T> {
	return new FiberError<T>("Panicked", exception);
}
