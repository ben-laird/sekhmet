/**
 * Reading a dict: `get` as an `Option`, `has`, `len` and `isEmpty`, and
 * the generators `keys`, `values` and `entries`.
 *
 * @module
 */

import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import { lookup, paramsOf } from "../records.ts";
import type { Dict } from "./core.ts";

/**
 * The value under a key, if the dict has it. A missing key is `None`, never
 * `undefined`, so a value that is itself `undefined` is `Some(undefined)`.
 *
 * @template K The type of the keys
 * @template V The type of the values
 * @param self The dict to read
 * @param key The key to look up, compared by the dict's key identity
 * @returns `Some` of the value, or `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { fromEntries, get } from "@sekhmet/collections/dict/mini";
 *
 * const ports = fromEntries([["http", 80]]);
 *
 * assertEquals(unwrap(get(ports, "http")), 80);
 * assertEquals(isNone(get(ports, "ftp")), true);
 * ```
 */
export function get<K, V>(self: Dict<K, V>, key: K): Option<V> {
	const record = lookup({ params: paramsOf(self), key });
	if (record === undefined) return None();
	return Some(record.value);
}

/**
 * Whether the dict has a key.
 *
 * @template K The type of the keys
 * @template V The type of the values
 * @param self The dict to check
 * @param key The key to look for, compared by the dict's key identity
 * @returns Whether an entry has that key
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { fromEntries, has } from "@sekhmet/collections/dict/mini";
 *
 * const ports = fromEntries([["http", 80]]);
 *
 * assertEquals(has(ports, "http"), true);
 * assertEquals(has(ports, "ftp"), false);
 * ```
 */
export function has<K, V>(self: Dict<K, V>, key: K): boolean {
	return lookup({ params: paramsOf(self), key }) !== undefined;
}

/**
 * How many entries the dict holds.
 *
 * @template K The type of the keys
 * @template V The type of the values
 * @param self The dict to measure
 * @returns Its number of entries
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { fromEntries, len } from "@sekhmet/collections/dict/mini";
 *
 * assertEquals(len(fromEntries([["a", 1], ["b", 2]])), 2);
 * ```
 */
export function len<K, V>(self: Dict<K, V>): number {
	return paramsOf(self).records.size;
}

/**
 * Whether the dict holds no entries.
 *
 * @template K The type of the keys
 * @template V The type of the values
 * @param self The dict to check
 * @returns Whether it has no entries
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { dict, fromEntries, isEmpty } from "@sekhmet/collections/dict/mini";
 *
 * assertEquals(isEmpty(dict()), true);
 * assertEquals(isEmpty(fromEntries([["a", 1]])), false);
 * ```
 */
export function isEmpty<K, V>(self: Dict<K, V>): boolean {
	return paramsOf(self).records.size === 0;
}

/**
 * The dict's keys, in insertion order: each the key its entry was first
 * inserted with.
 *
 * @template K The type of the keys
 * @template V The type of the values
 * @param self The dict to read
 * @returns A generator of its keys
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { fromEntries, keys } from "@sekhmet/collections/dict/mini";
 *
 * assertEquals([...keys(fromEntries([["a", 1], ["b", 2]]))], ["a", "b"]);
 * ```
 */
export function* keys<K, V>(self: Dict<K, V>): Generator<K, void, undefined> {
	for (const { key } of paramsOf(self).records.values()) yield key;
}

/**
 * The dict's values, in insertion order.
 *
 * @template K The type of the keys
 * @template V The type of the values
 * @param self The dict to read
 * @returns A generator of its values
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { fromEntries, values } from "@sekhmet/collections/dict/mini";
 *
 * assertEquals([...values(fromEntries([["a", 1], ["b", 2]]))], [1, 2]);
 * ```
 */
export function* values<K, V>(self: Dict<K, V>): Generator<V, void, undefined> {
	for (const { value } of paramsOf(self).records.values()) yield value;
}

/**
 * The dict's `[key, value]` pairs, in insertion order, as `for…of` over
 * the dict yields them.
 *
 * @template K The type of the keys
 * @template V The type of the values
 * @param self The dict to read
 * @returns A generator of fresh pairs
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { entries, fromEntries } from "@sekhmet/collections/dict/mini";
 *
 * assertEquals([...entries(fromEntries([["a", 1]]))], [["a", 1]]);
 * ```
 */
export function* entries<K, V>(
	self: Dict<K, V>,
): Generator<[K, V], void, undefined> {
	yield* self;
}
