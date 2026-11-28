/**
 * The {@linkcode List} class, its params, its empty constructor `list`,
 * and {@linkcode LIST_MAX_LEN}.
 *
 * @module
 */

import { getStructParams, Struct } from "@sekhmet/primordials/struct";

/** The longest a list can be: the maximum array length, `2 ** 32 - 1`. */
export const LIST_MAX_LEN: number = 2 ** 32 - 1;

/** What a {@linkcode List} wraps. */
export interface ListParams<T> {
	/** The native array the list owns; only the list's functions touch it */
	readonly items: T[];
}

/**
 * A mutable, growable sequence whose reads say "maybe" with an `Option`
 * instead of `undefined`: `get`, `first`, `last`, `pop`, `shift` and `find`
 * return `Option<T>`, and a write that can fail (`push`, `set`) returns a
 * `Result` that hands the value back. It wraps a private native array.
 *
 * A list is mutable, so it is invariant in `T`. It iterates its elements
 * in order with `for…of`; mutating it while iterating behaves as an
 * array's iterator does.
 *
 * Build one with `list()`, `fromArray` or `fromIterable`, each of which
 * owns a fresh array. `new List({ items })` adopts `items` itself, so
 * whoever kept a reference to it could change the list behind its back.
 *
 * @template T The type of the elements
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { unwrap } from "@sekhmet/enum/option/mini";
 * import { fromArray, get } from "@sekhmet/collections/list/mini";
 *
 * const letters = fromArray(["a", "b", "c"]);
 *
 * assertEquals(unwrap(get(letters, 1)), "b");
 * assertEquals([...letters], ["a", "b", "c"]);
 * ```
 */
export class List<in out T> extends Struct<ListParams<T>> {
	/**
	 * The list's elements, in order.
	 *
	 * @returns A generator of the elements
	 */
	*[Symbol.iterator](): Generator<T, void, undefined> {
		yield* getStructParams(this).items;
	}
}

/**
 * An empty list.
 *
 * @template T The type of the elements
 * @returns A new, empty list
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { len, list } from "@sekhmet/collections/list/mini";
 *
 * const empty = list<number>();
 * assertEquals(len(empty), 0);
 * ```
 */
export function list<T>(): List<T> {
	return new List<T>({ items: [] });
}
