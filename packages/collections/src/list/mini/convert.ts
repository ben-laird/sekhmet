/**
 * Converting between a list and the platform: `fromArray`, `fromIterable`
 * and `toArray`, each of which copies.
 *
 * @module
 */

import { itemsOf } from "../items.ts";
import { List } from "./core.ts";

/**
 * A list of an array's elements, in order. The list owns a copy, so later
 * changes to `array` don't reach it; a hole reads as `undefined`.
 *
 * @template T The type of the elements
 * @param array The elements
 * @returns A new list of them
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { fromArray, len } from "@sekhmet/collections/list/mini";
 *
 * const source = [1, 2];
 * const numbers = fromArray(source);
 * source.push(3);
 *
 * assertEquals(len(numbers), 2);
 * ```
 */
export function fromArray<T>(array: readonly T[]): List<T> {
	return new List<T>({ items: Array.from(array) });
}

/**
 * A list of an iterable's elements, in the order it yields them.
 *
 * @template T The type of the elements
 * @param iterable The elements
 * @returns A new list of them
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { fromIterable, toArray } from "@sekhmet/collections/list/mini";
 *
 * assertEquals(toArray(fromIterable(new Set(["a", "b"]))), ["a", "b"]);
 * ```
 */
export function fromIterable<T>(iterable: Iterable<T>): List<T> {
	return new List<T>({ items: Array.from(iterable) });
}

/**
 * A copy of the list's elements as a native array, in order. Changing the
 * array doesn't change the list.
 *
 * @template T The type of the elements
 * @param self The list to copy
 * @returns A new array of its elements
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { fromArray, len, toArray } from "@sekhmet/collections/list/mini";
 *
 * const numbers = fromArray([1, 2]);
 * const copy = toArray(numbers);
 * copy.push(3);
 *
 * assertEquals(copy, [1, 2, 3]);
 * assertEquals(len(numbers), 2);
 * ```
 */
export function toArray<T>(self: List<T>): T[] {
	return Array.from(itemsOf(self));
}
