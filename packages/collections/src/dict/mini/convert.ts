/**
 * Converting between a dict and the platform: `fromMap`, `fromEntries`
 * and `toMap`, each of which copies.
 *
 * @module
 */

import { paramsOf, write } from "../records.ts";
import { type Dict, dict } from "./core.ts";

/**
 * A dict of a map's entries, in its order, comparing keys as `Map` does.
 * The dict owns a copy, so later changes to `map` don't reach it.
 *
 * @template K The type of the keys
 * @template V The type of the values
 * @param map The entries
 * @returns A new dict of them
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { unwrap } from "@sekhmet/enum/option/mini";
 * import { fromMap, get } from "@sekhmet/collections/dict/mini";
 *
 * assertEquals(unwrap(get(fromMap(new Map([["a", 1]])), "a")), 1);
 * ```
 */
export function fromMap<K, V>(map: ReadonlyMap<K, V>): Dict<K, V> {
	return fromEntries(map);
}

/**
 * A dict of an iterable's `[key, value]` pairs, inserted in order (for a
 * repeated key, the last value wins and the first key is kept), comparing
 * keys as `Map` does. For keys compared by a projection, pass the pairs to
 * `keyedBy({ key, entries })`.
 *
 * @template K The type of the keys
 * @template V The type of the values
 * @param entries The pairs
 * @returns A new dict of them
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { unwrap } from "@sekhmet/enum/option/mini";
 * import { fromEntries, get, len } from "@sekhmet/collections/dict/mini";
 *
 * const ports = fromEntries([["http", 80], ["http", 8080]]);
 *
 * assertEquals(unwrap(get(ports, "http")), 8080);
 * assertEquals(len(ports), 1);
 * ```
 */
export function fromEntries<K, V>(
	entries: Iterable<readonly [K, V]>,
): Dict<K, V> {
	const filled = dict<K, V>();
	const params = paramsOf(filled);
	for (const [key, value] of entries) write({ params, key, value });
	return filled;
}

/**
 * A copy of the dict as a native `Map` from each entry's key to its value,
 * in insertion order. For a dict made by `keyedBy`, the map is keyed by the
 * entries' original keys, which it compares as `Map` does.
 *
 * @template K The type of the keys
 * @template V The type of the values
 * @param self The dict to copy
 * @returns A new map of its entries
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { fromEntries, toMap } from "@sekhmet/collections/dict/mini";
 *
 * assertEquals(toMap(fromEntries([["a", 1]])), new Map([["a", 1]]));
 * ```
 */
export function toMap<K, V>(self: Dict<K, V>): Map<K, V> {
	return new Map(self);
}
