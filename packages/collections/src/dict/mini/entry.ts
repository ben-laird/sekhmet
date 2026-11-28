/**
 * `entry`: one key's place in a dict, as an `Entry` enum.
 *
 * @module
 */

import { type Entry, Occupied, Vacant } from "@/src/entry/mini/core.ts";
import { lookup, paramsOf } from "../records.ts";
import type { Dict } from "./core.ts";

/**
 * The key's place in the dict, as Rust's `HashMap::entry` gives it:
 * `Occupied` when the dict has the key, `Vacant` when it doesn't. Act on
 * the dict through the entry (`orInsert`, `andModify`, `insert`, `remove`
 * from `@sekhmet/collections/entry`), and change it only through the entry
 * while you hold it.
 *
 * @template K The type of the keys
 * @template V The type of the values
 * @param self The dict
 * @param key The key, compared by the dict's key identity
 * @returns The key's entry
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { entry, fromEntries } from "@sekhmet/collections/dict/mini";
 *
 * const stock = fromEntries([["apples", 3]]);
 * const said = match(entry(stock, "apples"))({
 * 	Occupied: () => "in the catalogue",
 * 	Vacant: () => "new",
 * });
 *
 * assertEquals(said, "in the catalogue");
 * ```
 */
export function entry<K, V>(self: Dict<K, V>, key: K): Entry<K, V> {
	const slot = { dict: self, key };
	if (lookup({ params: paramsOf(self), key }) === undefined) {
		return Vacant(slot);
	}
	return Occupied(slot);
}
