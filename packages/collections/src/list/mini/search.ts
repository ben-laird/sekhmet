/**
 * Searching a list: `find` and `position` by a predicate, and
 * `binarySearch` over a sorted list by an `Ordering` comparison.
 *
 * @module
 */

import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import { isEq, isLt, type Ordering } from "@sekhmet/enum/ordering/mini";
import { Err, Ok, type Result } from "@sekhmet/enum/result/mini";
import { elementAt, itemsOf } from "../items.ts";
import type { List } from "./core.ts";

/**
 * The first element that satisfies a predicate, if any does. A type-guard
 * predicate narrows the element's type.
 *
 * @template T The type of the elements
 * @template U The type the predicate guards
 * @param self The list to search
 * @param predicate Tests each element, in order, until one passes
 * @returns `Some` of the first passing element, or `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, type Option, unwrap } from "@sekhmet/enum/option/mini";
 * import { find, fromArray } from "@sekhmet/collections/list/mini";
 *
 * const mixed = fromArray<string | number>(["a", 2, "c"]);
 * const number: Option<number> = find(mixed, (v): v is number => typeof v === "number");
 *
 * assertEquals(unwrap(number), 2);
 * assertEquals(isNone(find(fromArray([1, 3]), (n) => n % 2 === 0)), true);
 * ```
 */
export function find<T, U extends T>(
	self: List<T>,
	predicate: (element: T) => element is U,
): Option<U>;
/**
 * The first element that satisfies a predicate, if any does.
 *
 * @template T The type of the elements
 * @param self The list to search
 * @param predicate Tests each element, in order, until one passes
 * @returns `Some` of the first passing element, or `None`
 */
export function find<T>(
	self: List<T>,
	predicate: (element: T) => boolean,
): Option<T>;
export function find<T>(
	self: List<T>,
	predicate: (element: T) => boolean,
): Option<T> {
	for (const element of itemsOf(self)) {
		if (predicate(element)) return Some(element);
	}
	return None();
}

/**
 * The index of the first element that satisfies a predicate, if any does.
 *
 * @template T The type of the elements
 * @param self The list to search
 * @param predicate Tests each element, in order, until one passes
 * @returns `Some` of the first passing index, or `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { fromArray, position } from "@sekhmet/collections/list/mini";
 *
 * const letters = fromArray(["a", "b", "b"]);
 *
 * assertEquals(unwrap(position(letters, (l) => l === "b")), 1);
 * assertEquals(isNone(position(letters, (l) => l === "z")), true);
 * ```
 */
export function position<T>(
	self: List<T>,
	predicate: (element: T) => boolean,
): Option<number> {
	const items = itemsOf(self);
	for (let index = 0; index < items.length; index++) {
		if (predicate(elementAt({ items, index }))) return Some(index);
	}
	return None();
}

/** What {@linkcode binarySearch} looks for, and how it compares. */
export interface BinarySearchOptions<T> {
	/** The value to look for */
	readonly target: T;
	/**
	 * Orders an element of the list against the target: `Less` when the
	 * element sorts before it, `Equal` when it matches, `Greater` after it.
	 * The list must be sorted by it.
	 */
	readonly compare: (element: T, target: T) => Ordering;
}

/**
 * Looks for a target in a list sorted by `compare`, in `O(log n)`
 * comparisons. `Ok(index)` is the first index whose element is `Equal` to
 * the target. `Err(insertAt)` means none is, and `insertAt` is where the
 * target would go to keep the list sorted: every element before it is
 * `Less`, every element from it on is `Greater`.
 *
 * On a list that isn't sorted by `compare` the answer is unspecified, but
 * it is always an `Ok` or `Err` of an index in `[0, len]`.
 *
 * @template T The type of the elements
 * @param self The sorted list to search
 * @param options The target, and the comparison the list is sorted by
 * @returns `Ok` of the first matching index, or `Err` of the insertion point
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { compareNumbers } from "@sekhmet/enum/ordering/mini";
 * import { unwrap, unwrapErr } from "@sekhmet/enum/result/mini";
 * import { binarySearch, fromArray } from "@sekhmet/collections/list/mini";
 *
 * const sorted = fromArray([1, 3, 3, 7]);
 *
 * assertEquals(unwrap(binarySearch(sorted, { target: 3, compare: compareNumbers })), 1);
 * assertEquals(unwrapErr(binarySearch(sorted, { target: 4, compare: compareNumbers })), 3);
 * ```
 */
export function binarySearch<T>(
	self: List<T>,
	options: BinarySearchOptions<T>,
): Result<number, number> {
	const { target, compare } = options;
	const items = itemsOf(self);
	let low = 0;
	let high = items.length;
	while (low < high) {
		const index = low + Math.floor((high - low) / 2);
		if (isLt(compare(elementAt({ items, index }), target))) {
			low = index + 1;
		} else {
			high = index;
		}
	}
	if (low < items.length) {
		if (isEq(compare(elementAt({ items, index: low }), target))) {
			return Ok(low);
		}
	}
	return Err(low);
}
