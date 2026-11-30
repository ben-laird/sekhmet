/**
 * Testing an effect error: `isFailed` and `isExceptionOccurred`,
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
import type { EffectError, EffectErrorVariants } from "./core.ts";

/**
 * Checks whether an effect error is `Failed`: the effect failed with the typed error its type names.
 *
 * Narrows the variant, so the typed error can be read directly.
 *
 * @template T The typed error
 * @param self The effect error to check
 * @returns Whether it is `Failed`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { type EffectError, ExceptionOccurred, Failed, isFailed } from "@sekhmet/effect/effect-error/mini";
 *
 * const error: string = "not found";
 * const exception: unknown = new Error("boom");
 *
 * const held: EffectError<string> = Failed(error);
 * const other: EffectError<string> = ExceptionOccurred(exception);
 *
 * assertEquals(isFailed(held), true);
 * assertEquals(isFailed(other), false);
 * ```
 */
export function isFailed<T>(
	self: EffectError<T>,
): self is Enum<Isolate<EffectErrorVariants<T>, "Failed">> & EffectError<T> {
	return isolate(self, "Failed");
}

/**
 * Checks whether an effect error is `Failed`, with the typed error satisfying a
 * predicate.
 *
 * On an effect error already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @template T The typed error
 * @param self The effect error to check
 * @param predicate Tests the typed error
 * @returns Whether it is `Failed` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { type EffectError, Failed, isFailedAnd } from "@sekhmet/effect/effect-error/mini";
 *
 * const error: string = "not found";
 *
 * const held: EffectError<string> = Failed(error);
 *
 * assertEquals(isFailedAnd(held, (candidate) => candidate === error), true);
 * assertEquals(isFailedAnd(held, () => false), false);
 * ```
 */
export function isFailedAnd<T>(
	self: Enum<Isolate<EffectErrorVariants<T>, "Failed">> & EffectError<T>,
	predicate: (error: T) => boolean,
): boolean;
/**
 * Checks whether an effect error is `Failed`, with the typed error satisfying a
 * predicate, narrowing the variant when it is: the form for an effect error
 * not yet narrowed to `Failed`.
 *
 * @template T The typed error
 * @param self The effect error to check
 * @param predicate Tests the typed error
 * @returns Whether it is `Failed` and the predicate holds
 */
export function isFailedAnd<T>(
	self: EffectError<T>,
	predicate: (error: T) => boolean,
): self is Enum<Isolate<EffectErrorVariants<T>, "Failed">> & EffectError<T>;
export function isFailedAnd<T>(
	self: EffectError<T>,
	predicate: (error: T) => boolean,
): boolean {
	return isolateAnd(self, "Failed", predicate);
}

/**
 * Checks whether an effect error is `ExceptionOccurred`: a callback threw, outside the effect's typed errors.
 *
 * Narrows the variant, so the thrown exception can be read directly.
 *
 * @template T The typed error
 * @param self The effect error to check
 * @returns Whether it is `ExceptionOccurred`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { type EffectError, ExceptionOccurred, Failed, isExceptionOccurred } from "@sekhmet/effect/effect-error/mini";
 *
 * const exception: unknown = new Error("boom");
 * const error: string = "not found";
 *
 * const held: EffectError<string> = ExceptionOccurred(exception);
 * const other: EffectError<string> = Failed(error);
 *
 * assertEquals(isExceptionOccurred(held), true);
 * assertEquals(isExceptionOccurred(other), false);
 * ```
 */
export function isExceptionOccurred<T>(
	self: EffectError<T>,
): self is Enum<Isolate<EffectErrorVariants<T>, "ExceptionOccurred">> &
	EffectError<T> {
	return isolate(self, "ExceptionOccurred");
}

/**
 * Checks whether an effect error is `ExceptionOccurred`, with the thrown exception satisfying a
 * predicate.
 *
 * On an effect error already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @template T The typed error
 * @param self The effect error to check
 * @param predicate Tests the thrown exception
 * @returns Whether it is `ExceptionOccurred` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { type EffectError, ExceptionOccurred, isExceptionOccurredAnd } from "@sekhmet/effect/effect-error/mini";
 *
 * const exception: unknown = new Error("boom");
 *
 * const held: EffectError<string> = ExceptionOccurred(exception);
 *
 * assertEquals(isExceptionOccurredAnd(held, (candidate) => candidate === exception), true);
 * assertEquals(isExceptionOccurredAnd(held, () => false), false);
 * ```
 */
export function isExceptionOccurredAnd<T>(
	self: Enum<Isolate<EffectErrorVariants<T>, "ExceptionOccurred">> &
		EffectError<T>,
	predicate: (exception: unknown) => boolean,
): boolean;
/**
 * Checks whether an effect error is `ExceptionOccurred`, with the thrown exception satisfying a
 * predicate, narrowing the variant when it is: the form for an effect error
 * not yet narrowed to `ExceptionOccurred`.
 *
 * @template T The typed error
 * @param self The effect error to check
 * @param predicate Tests the thrown exception
 * @returns Whether it is `ExceptionOccurred` and the predicate holds
 */
export function isExceptionOccurredAnd<T>(
	self: EffectError<T>,
	predicate: (exception: unknown) => boolean,
): self is Enum<Isolate<EffectErrorVariants<T>, "ExceptionOccurred">> &
	EffectError<T>;
export function isExceptionOccurredAnd<T>(
	self: EffectError<T>,
	predicate: (exception: unknown) => boolean,
): boolean {
	return isolateAnd(self, "ExceptionOccurred", predicate);
}
