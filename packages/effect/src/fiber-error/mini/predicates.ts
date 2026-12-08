/**
 * Testing a fiber error: `isFailed`, `isCancelled` and `isPanicked`,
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
import type { FiberError, FiberErrorVariants } from "./core.ts";

/**
 * Checks whether a fiber error is `Failed`: the fiber's effect failed with its typed error.
 *
 * Narrows the variant, so the typed error can be read directly.
 *
 * @template T The typed error
 * @param self The fiber error to check
 * @returns Whether it is `Failed`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Cancelled, Failed, type FiberError, isFailed } from "@sekhmet/effect/fiber-error/mini";
 *
 * const error: string = "not found";
 *
 * const held: FiberError<string> = Failed(error);
 * const other: FiberError<string> = Cancelled();
 *
 * assertEquals(isFailed(held), true);
 * assertEquals(isFailed(other), false);
 * ```
 */
export function isFailed<T>(
	self: FiberError<T>,
): self is Enum<Isolate<FiberErrorVariants<T>, "Failed">> & FiberError<T> {
	return isolate(self, "Failed");
}

/**
 * Checks whether a fiber error is `Failed`, with the typed error satisfying a
 * predicate.
 *
 * On a fiber error already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @template T The typed error
 * @param self The fiber error to check
 * @param predicate Tests the typed error
 * @returns Whether it is `Failed` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Failed, type FiberError, isFailedAnd } from "@sekhmet/effect/fiber-error/mini";
 *
 * const error: string = "not found";
 *
 * const held: FiberError<string> = Failed(error);
 *
 * assertEquals(isFailedAnd(held, (candidate) => candidate === error), true);
 * assertEquals(isFailedAnd(held, () => false), false);
 * ```
 */
export function isFailedAnd<T>(
	self: Enum<Isolate<FiberErrorVariants<T>, "Failed">> & FiberError<T>,
	predicate: (error: T) => boolean,
): boolean;
/**
 * Checks whether a fiber error is `Failed`, with the typed error satisfying a
 * predicate, narrowing the variant when it is: the form for a fiber error
 * not yet narrowed to `Failed`.
 *
 * @template T The typed error
 * @param self The fiber error to check
 * @param predicate Tests the typed error
 * @returns Whether it is `Failed` and the predicate holds
 */
export function isFailedAnd<T>(
	self: FiberError<T>,
	predicate: (error: T) => boolean,
): self is Enum<Isolate<FiberErrorVariants<T>, "Failed">> & FiberError<T>;
export function isFailedAnd<T>(
	self: FiberError<T>,
	predicate: (error: T) => boolean,
): boolean {
	return isolateAnd(self, "Failed", predicate);
}

/**
 * Checks whether a fiber error is `Cancelled`: the fiber was cancelled before it completed.
 *
 * Narrows the variant.
 *
 * @template T The typed error
 * @param self The fiber error to check
 * @returns Whether it is `Cancelled`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Cancelled, type FiberError, isCancelled, Panicked } from "@sekhmet/effect/fiber-error/mini";
 *
 * const exception: unknown = new Error("boom");
 *
 * const held: FiberError<string> = Cancelled();
 * const other: FiberError<string> = Panicked(exception);
 *
 * assertEquals(isCancelled(held), true);
 * assertEquals(isCancelled(other), false);
 * ```
 */
export function isCancelled<T>(
	self: FiberError<T>,
): self is Enum<Isolate<FiberErrorVariants<T>, "Cancelled">> & FiberError<T> {
	return isolate(self, "Cancelled");
}

/**
 * Checks whether a fiber error is `Panicked`: the fiber's effect threw: a bug, not a typed failure.
 *
 * Narrows the variant, so the thrown exception can be read directly.
 *
 * @template T The typed error
 * @param self The fiber error to check
 * @returns Whether it is `Panicked`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Failed, type FiberError, isPanicked, Panicked } from "@sekhmet/effect/fiber-error/mini";
 *
 * const exception: unknown = new Error("boom");
 * const error: string = "not found";
 *
 * const held: FiberError<string> = Panicked(exception);
 * const other: FiberError<string> = Failed(error);
 *
 * assertEquals(isPanicked(held), true);
 * assertEquals(isPanicked(other), false);
 * ```
 */
export function isPanicked<T>(
	self: FiberError<T>,
): self is Enum<Isolate<FiberErrorVariants<T>, "Panicked">> & FiberError<T> {
	return isolate(self, "Panicked");
}

/**
 * Checks whether a fiber error is `Panicked`, with the thrown exception satisfying a
 * predicate.
 *
 * On a fiber error already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @template T The typed error
 * @param self The fiber error to check
 * @param predicate Tests the thrown exception
 * @returns Whether it is `Panicked` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { type FiberError, isPanickedAnd, Panicked } from "@sekhmet/effect/fiber-error/mini";
 *
 * const exception: unknown = new Error("boom");
 *
 * const held: FiberError<string> = Panicked(exception);
 *
 * assertEquals(isPanickedAnd(held, (candidate) => candidate === exception), true);
 * assertEquals(isPanickedAnd(held, () => false), false);
 * ```
 */
export function isPanickedAnd<T>(
	self: Enum<Isolate<FiberErrorVariants<T>, "Panicked">> & FiberError<T>,
	predicate: (exception: unknown) => boolean,
): boolean;
/**
 * Checks whether a fiber error is `Panicked`, with the thrown exception satisfying a
 * predicate, narrowing the variant when it is: the form for a fiber error
 * not yet narrowed to `Panicked`.
 *
 * @template T The typed error
 * @param self The fiber error to check
 * @param predicate Tests the thrown exception
 * @returns Whether it is `Panicked` and the predicate holds
 */
export function isPanickedAnd<T>(
	self: FiberError<T>,
	predicate: (exception: unknown) => boolean,
): self is Enum<Isolate<FiberErrorVariants<T>, "Panicked">> & FiberError<T>;
export function isPanickedAnd<T>(
	self: FiberError<T>,
	predicate: (exception: unknown) => boolean,
): boolean {
	return isolateAnd(self, "Panicked", predicate);
}
