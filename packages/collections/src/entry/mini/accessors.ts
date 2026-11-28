/**
 * Reading an entry: `key`, and `value` as an `Option`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import { assertVacant, occupiedRecord } from "../slot.ts";
import type { Entry } from "./core.ts";

/**
 * The entry's key. For `Occupied`, that is the key stored in the dict,
 * which a `keyedBy` dict keeps from the entry's first insert (it may be a
 * different, equal key from the one `entry` was given); for `Vacant`, the
 * key `entry` was given.
 *
 * @template K The type of the dict's keys
 * @template V The type of the dict's values
 * @param self The entry to read
 * @returns Its key
 * @throws {Panic} `Panic (Invariant)` when the entry is stale
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { keyedBy } from "@sekhmet/collections/dict";
 * import { key } from "@sekhmet/collections/entry/mini";
 *
 * const users = keyedBy<string, number>({ key: (name) => name.toLowerCase() });
 * users.insert({ key: "Ada", value: 1 });
 *
 * assertEquals(key(users.entry("ADA")), "Ada");
 * assertEquals(key(users.entry("Bob")), "Bob");
 * ```
 */
export function key<K, V>(self: Entry<K, V>): K {
	return match(self)({
		Occupied: (slot) => occupiedRecord(slot).key,
		Vacant: (slot) => {
			assertVacant(slot);
			return slot.key;
		},
	});
}

/**
 * The value under the entry's key: `Some` for `Occupied`, `None` for
 * `Vacant`.
 *
 * @template K The type of the dict's keys
 * @template V The type of the dict's values
 * @param self The entry to read
 * @returns `Some` of the current value, or `None`
 * @throws {Panic} `Panic (Invariant)` when the entry is stale
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { fromEntries } from "@sekhmet/collections/dict";
 * import { value } from "@sekhmet/collections/entry/mini";
 *
 * const ports = fromEntries([["http", 80]]);
 *
 * assertEquals(unwrap(value(ports.entry("http"))), 80);
 * assertEquals(isNone(value(ports.entry("ftp"))), true);
 * ```
 */
export function value<K, V>(self: Entry<K, V>): Option<V> {
	return match(self)({
		Occupied: (slot) => Some(occupiedRecord(slot).value),
		Vacant: (slot) => {
			assertVacant(slot);
			return None<V>();
		},
	});
}
