/**
 * Testing a list error: `isOutOfBounds` and `isFull`, each with an `…And`
 * form that also tests what it holds.
 *
 * @module
 */

import {
	type Enum,
	type Isolate,
	isolate,
	isolateAnd,
} from "@sekhmet/enum/core/mini";
import type {
	FullWrite,
	ListError,
	ListErrorVariants,
	OutOfBoundsWrite,
} from "./core.ts";

/**
 * Checks whether the write was to an index the list doesn't have.
 *
 * Narrows the variant, so what it holds can be read directly.
 *
 * @template T The type of the value handed back
 * @param self The error to check
 * @returns Whether it is `OutOfBounds`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Full, isOutOfBounds, OutOfBounds } from "@sekhmet/collections/list-error/mini";
 *
 * assertEquals(isOutOfBounds(OutOfBounds({ index: 1, len: 0, value: "a" })), true);
 * assertEquals(isOutOfBounds(Full({ len: 0, value: "a" })), false);
 * ```
 */
export function isOutOfBounds<T>(
	self: ListError<T>,
): self is Enum<Isolate<ListErrorVariants<T>, "OutOfBounds">> & ListError<T> {
	return isolate(self, "OutOfBounds");
}

/**
 * Checks whether the write was to an index the list doesn't have, and what
 * it holds satisfies a predicate, narrowing the variant when it does.
 *
 * @template T The type of the value handed back
 * @param self The error to check
 * @param predicate Tests the index, the length and the value
 * @returns Whether it is `OutOfBounds` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isOutOfBoundsAnd, OutOfBounds } from "@sekhmet/collections/list-error/mini";
 *
 * const error = OutOfBounds({ index: -1, len: 3, value: "a" });
 * assertEquals(isOutOfBoundsAnd(error, ({ index }) => index < 0), true);
 * ```
 */
export function isOutOfBoundsAnd<T>(
	self: ListError<T>,
	predicate: (outOfBounds: OutOfBoundsWrite<T>) => boolean,
): self is Enum<Isolate<ListErrorVariants<T>, "OutOfBounds">> & ListError<T> {
	return isolateAnd(self, "OutOfBounds", predicate);
}

/**
 * Checks whether the push met a list at its maximum length.
 *
 * Narrows the variant, so what it holds can be read directly.
 *
 * @template T The type of the value handed back
 * @param self The error to check
 * @returns Whether it is `Full`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Full, isFull, OutOfBounds } from "@sekhmet/collections/list-error/mini";
 *
 * assertEquals(isFull(Full({ len: 2 ** 32 - 1, value: "a" })), true);
 * assertEquals(isFull(OutOfBounds({ index: 1, len: 0, value: "a" })), false);
 * ```
 */
export function isFull<T>(
	self: ListError<T>,
): self is Enum<Isolate<ListErrorVariants<T>, "Full">> & ListError<T> {
	return isolate(self, "Full");
}

/**
 * Checks whether the push met a list at its maximum length, and what it
 * holds satisfies a predicate, narrowing the variant when it does.
 *
 * @template T The type of the value handed back
 * @param self The error to check
 * @param predicate Tests the length and the value
 * @returns Whether it is `Full` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Full, isFullAnd } from "@sekhmet/collections/list-error/mini";
 *
 * assertEquals(isFullAnd(Full({ len: 2 ** 32 - 1, value: "a" }), ({ value }) => value === "a"), true);
 * ```
 */
export function isFullAnd<T>(
	self: ListError<T>,
	predicate: (full: FullWrite<T>) => boolean,
): self is Enum<Isolate<ListErrorVariants<T>, "Full">> & ListError<T> {
	return isolateAnd(self, "Full", predicate);
}
