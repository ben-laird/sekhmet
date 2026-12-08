/**
 * The {@linkcode EffectError} class and its `Failed` and `ExceptionOccurred`
 * constructors.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini";

/**
 * The variants of a {@linkcode EffectError}, for type-level work on them.
 *
 * @template T The typed error
 */
type Variants<T> = Split<{
	/** The effect failed with the typed error its type names. */
	Failed: [error: T];
	/** A callback threw, outside the effect's typed errors. */
	ExceptionOccurred: [exception: unknown];
}>;

export type { Variants as EffectErrorVariants };

/**
 * How an effect fails: `Failed(error)` with the typed error its type names,
 * or `ExceptionOccurred(exception)` when a callback threw. A fiber reports the
 * first as its own `Failed` and the second as `Panicked`.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { type EffectError, Failed } from "@sekhmet/effect/effect-error/mini";
 *
 * const error: EffectError<string> = Failed("not found");
 * const line = match(error)({
 * 	Failed: (cause) => `failed: ${cause}`,
 * 	ExceptionOccurred: (exception) => `threw: ${String(exception)}`,
 * });
 *
 * assertEquals(line, "failed: not found");
 * ```
 *
 * @template T The typed error
 */
export class EffectError<T> extends Enum<Variants<T>> {}

/**
 * The effect failed with the typed error its type names.
 *
 * @template T The typed error
 * @param error The typed error
 * @returns The `Failed` effect error
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Failed, isFailed } from "@sekhmet/effect/effect-error/mini";
 *
 * const error: string = "not found";
 *
 * assertEquals(isFailed(Failed(error)), true);
 * ```
 */
export function Failed<T>(error: T): EffectError<T> {
	return new EffectError<T>("Failed", error);
}

/**
 * A callback threw, outside the effect's typed errors.
 *
 * @template T The typed error
 * @param exception The thrown exception
 * @returns The `ExceptionOccurred` effect error
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { ExceptionOccurred, isExceptionOccurred } from "@sekhmet/effect/effect-error/mini";
 *
 * const exception: unknown = new Error("boom");
 *
 * assertEquals(isExceptionOccurred(ExceptionOccurred(exception)), true);
 * ```
 */
export function ExceptionOccurred<T>(exception: unknown): EffectError<T> {
	return new EffectError<T>("ExceptionOccurred", exception);
}
