/**
 * Changing a list in place: `push` and `set`, which return a `Result`
 * that hands the value back on failure, and `pop` and `shift`, which
 * return what they took as an `Option`.
 *
 * @module
 */

import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import { Err, Ok, type Result } from "@sekhmet/enum/result/mini";
import {
	Full,
	type ListError,
	OutOfBounds,
} from "@/src/list-error/mini/core.ts";
import { elementAt, inBounds, itemsOf } from "../items.ts";
import { LIST_MAX_LEN, type List } from "./core.ts";

/** What {@linkcode set} writes, and where. */
export interface SetOptions<T> {
	/** The zero-based index to write to; it must already be in the list */
	readonly index: number;
	/** The value to write */
	readonly value: T;
}

/**
 * Appends a value to the end of the list. It fails only on a list already
 * at {@linkcode LIST_MAX_LEN}, with `Full`, handing the value back.
 *
 * @template T The type of the elements
 * @param self The list to append to
 * @param value The value to append
 * @returns `Ok` of the index the value landed at, or `Err(Full)` with the
 *   value
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { unwrap } from "@sekhmet/enum/result/mini";
 * import { list, push, toArray } from "@sekhmet/collections/list/mini";
 *
 * const letters = list<string>();
 *
 * assertEquals(unwrap(push(letters, "a")), 0);
 * assertEquals(unwrap(push(letters, "b")), 1);
 * assertEquals(toArray(letters), ["a", "b"]);
 * ```
 */
export function push<T>(self: List<T>, value: T): Result<number, ListError<T>> {
	const items = itemsOf(self);
	const len = items.length;
	if (len >= LIST_MAX_LEN) return Err(Full({ len, value }));
	items.push(value);
	return Ok(len);
}

/**
 * Replaces the element at an index the list already has. It never grows
 * the list: any other index (negative, past the end, or not an integer)
 * fails with `OutOfBounds`, handing the value back.
 *
 * @template T The type of the elements
 * @param self The list to write to
 * @param options The index, and the value to write there
 * @returns `Ok` of the element it replaced, or `Err(OutOfBounds)` with the
 *   value
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { unwrap, unwrapErr } from "@sekhmet/enum/result/mini";
 * import { rejectedValue } from "@sekhmet/collections/list-error/mini";
 * import { fromArray, set, toArray } from "@sekhmet/collections/list/mini";
 *
 * const letters = fromArray(["a", "b"]);
 *
 * assertEquals(unwrap(set(letters, { index: 1, value: "B" })), "b");
 * assertEquals(rejectedValue(unwrapErr(set(letters, { index: 2, value: "c" }))), "c");
 * assertEquals(toArray(letters), ["a", "B"]);
 * ```
 */
export function set<T>(
	self: List<T>,
	options: SetOptions<T>,
): Result<T, ListError<T>> {
	const { index, value } = options;
	const items = itemsOf(self);
	const len = items.length;
	if (!inBounds({ index, len })) {
		return Err(OutOfBounds({ index, len, value }));
	}
	const previous = elementAt({ items, index });
	items[index] = value;
	return Ok(previous);
}

/**
 * Removes the last element and returns it, if the list has one.
 *
 * @template T The type of the elements
 * @param self The list to take from
 * @returns `Some` of the removed element, or `None` when the list is empty
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { fromArray, pop } from "@sekhmet/collections/list/mini";
 *
 * const numbers = fromArray([1]);
 *
 * assertEquals(unwrap(pop(numbers)), 1);
 * assertEquals(isNone(pop(numbers)), true);
 * ```
 */
export function pop<T>(self: List<T>): Option<T> {
	const items = itemsOf(self);
	if (items.length === 0) return None();
	const element = elementAt({ items, index: items.length - 1 });
	items.length -= 1;
	return Some(element);
}

/**
 * Removes the first element and returns it, if the list has one. The
 * other elements move down one index, so this takes `O(n)`.
 *
 * @template T The type of the elements
 * @param self The list to take from
 * @returns `Some` of the removed element, or `None` when the list is empty
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { fromArray, shift } from "@sekhmet/collections/list/mini";
 *
 * const numbers = fromArray([1, 2]);
 *
 * assertEquals(unwrap(shift(numbers)), 1);
 * assertEquals(unwrap(shift(numbers)), 2);
 * assertEquals(isNone(shift(numbers)), true);
 * ```
 */
export function shift<T>(self: List<T>): Option<T> {
	const items = itemsOf(self);
	if (items.length === 0) return None();
	const element = elementAt({ items, index: 0 });
	items.shift();
	return Some(element);
}
