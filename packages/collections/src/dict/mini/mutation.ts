/**
 * Changing a dict in place: `insert` and `remove`, each returning the
 * value it replaced or took as an `Option`.
 *
 * @module
 */

import type { Option } from "@sekhmet/enum/option/mini";
import { erase, paramsOf, write } from "../records.ts";
import type { Dict } from "./core.ts";

/** What {@linkcode insert} writes, and under which key. */
export interface InsertOptions<K, V> {
	/** The key, compared by the dict's key identity */
	readonly key: K;
	/** The value to store under it */
	readonly value: V;
}

/**
 * Stores a value under a key, as Rust's `HashMap::insert` does: it returns
 * the value it replaced, if any. When the key is already there, only the
 * value changes; the entry keeps the key it was first inserted with and
 * its place in the iteration order.
 *
 * @template K The type of the keys
 * @template V The type of the values
 * @param self The dict to write to
 * @param options The key, and the value to store under it
 * @returns `Some` of the value replaced, or `None` for a new key
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { dict, insert } from "@sekhmet/collections/dict/mini";
 *
 * const hits = dict<string, number>();
 *
 * assertEquals(isNone(insert(hits, { key: "/", value: 1 })), true);
 * assertEquals(unwrap(insert(hits, { key: "/", value: 2 })), 1);
 * ```
 */
export function insert<K, V>(
	self: Dict<K, V>,
	options: InsertOptions<K, V>,
): Option<V> {
	const { key, value } = options;
	return write({ params: paramsOf(self), key, value });
}

/**
 * Removes a key and returns its value, if the dict has it.
 *
 * @template K The type of the keys
 * @template V The type of the values
 * @param self The dict to take from
 * @param key The key, compared by the dict's key identity
 * @returns `Some` of the removed value, or `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { fromEntries, remove } from "@sekhmet/collections/dict/mini";
 *
 * const ports = fromEntries([["http", 80]]);
 *
 * assertEquals(unwrap(remove(ports, "http")), 80);
 * assertEquals(isNone(remove(ports, "http")), true);
 * ```
 */
export function remove<K, V>(self: Dict<K, V>, key: K): Option<V> {
	return erase({ params: paramsOf(self), key });
}
