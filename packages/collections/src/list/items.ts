/**
 * Reading a list's native array: the one place an index read is narrowed
 * from `T | undefined` to `T`.
 *
 * @module
 */

import { getStructParams } from "@sekhmet/primordials/struct";
import { unreachable } from "@sekhmet/workflow/unreachable";
import type { List } from "./mini/core.ts";

/** A list's native array, which only the list's own functions touch. */
export function itemsOf<T>(list: List<T>): T[] {
	return getStructParams(list).items;
}

/** Whether `index` is an integer in `[0, len)`. */
export function inBounds({
	index,
	len,
}: {
	readonly index: number;
	readonly len: number;
}): boolean {
	return Number.isInteger(index) && index >= 0 && index < len;
}

/**
 * Narrows an element read at `index`: a list never holds a hole, so a read
 * in bounds is a `T`, even when `T` itself includes `undefined`.
 */
function isElement<T>(
	_element: T | undefined,
	at: { readonly items: readonly T[]; readonly index: number },
): _element is T {
	return inBounds({ index: at.index, len: at.items.length });
}

/** The element at an index the caller has checked is in bounds. */
export function elementAt<T>({
	items,
	index,
}: {
	readonly items: readonly T[];
	readonly index: number;
}): T {
	const element = items[index];
	if (isElement(element, { items, index })) return element;
	return unreachable();
}
