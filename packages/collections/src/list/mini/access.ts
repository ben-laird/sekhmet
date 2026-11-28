/**
 * Reading a list: `get`, `first` and `last` as an `Option`, and `len` and
 * `isEmpty`.
 *
 * @module
 */

import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import { elementAt, inBounds, itemsOf } from "../items.ts";
import type { List } from "./core.ts";

/**
 * The element at an index, if the list has it. An index the list doesn't
 * have (negative, past the end, or not an integer) is `None`, never
 * `undefined`, so an element that is itself `undefined` is `Some(undefined)`.
 *
 * @template T The type of the elements
 * @param self The list to read
 * @param index The zero-based index
 * @returns `Some` of the element at `index`, or `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { fromArray, get } from "@sekhmet/collections/list/mini";
 *
 * const letters = fromArray(["a", "b"]);
 *
 * assertEquals(unwrap(get(letters, 0)), "a");
 * assertEquals(isNone(get(letters, 2)), true);
 * assertEquals(isNone(get(letters, -1)), true);
 * ```
 */
export function get<T>(self: List<T>, index: number): Option<T> {
	const items = itemsOf(self);
	if (!inBounds({ index, len: items.length })) return None();
	return Some(elementAt({ items, index }));
}

/**
 * The first element, if the list has one.
 *
 * @template T The type of the elements
 * @param self The list to read
 * @returns `Some` of the first element, or `None` when the list is empty
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { first, fromArray, list } from "@sekhmet/collections/list/mini";
 *
 * assertEquals(unwrap(first(fromArray([1, 2]))), 1);
 * const empty = list<number>();
 * assertEquals(isNone(first(empty)), true);
 * ```
 */
export function first<T>(self: List<T>): Option<T> {
	return get(self, 0);
}

/**
 * The last element, if the list has one.
 *
 * @template T The type of the elements
 * @param self The list to read
 * @returns `Some` of the last element, or `None` when the list is empty
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { fromArray, last, list } from "@sekhmet/collections/list/mini";
 *
 * assertEquals(unwrap(last(fromArray([1, 2]))), 2);
 * const empty = list<number>();
 * assertEquals(isNone(last(empty)), true);
 * ```
 */
export function last<T>(self: List<T>): Option<T> {
	return get(self, itemsOf(self).length - 1);
}

/**
 * How many elements the list holds.
 *
 * @template T The type of the elements
 * @param self The list to measure
 * @returns Its length
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { fromArray, len } from "@sekhmet/collections/list/mini";
 *
 * assertEquals(len(fromArray(["a", "b"])), 2);
 * ```
 */
export function len<T>(self: List<T>): number {
	return itemsOf(self).length;
}

/**
 * Whether the list holds no elements.
 *
 * @template T The type of the elements
 * @param self The list to check
 * @returns Whether its length is zero
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { fromArray, isEmpty, list } from "@sekhmet/collections/list/mini";
 *
 * assertEquals(isEmpty(list()), true);
 * assertEquals(isEmpty(fromArray([0])), false);
 * ```
 */
export function isEmpty<T>(self: List<T>): boolean {
	return itemsOf(self).length === 0;
}
