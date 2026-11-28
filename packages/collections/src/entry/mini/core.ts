/**
 * The {@linkcode Entry} class, what both its variants hold
 * ({@linkcode EntrySlot}), and its `Occupied` and `Vacant` constructors.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini";
import type { Dict } from "@/src/dict/mini/core.ts";

/** Where an entry points: a dict, and a key in it. */
export interface EntrySlot<K, V> {
	/** The dict the entry reads and writes */
	readonly dict: Dict<K, V>;
	/** The key the entry was made for */
	readonly key: K;
}

/**
 * The variants of an {@linkcode Entry}, for type-level work on them.
 *
 * @template K The type of the dict's keys
 * @template V The type of the dict's values
 */
type Variants<K, V> = Split<{
	/** The dict has the key. */
	Occupied: [occupied: EntrySlot<K, V>];
	/** The dict doesn't have the key. */
	Vacant: [vacant: EntrySlot<K, V>];
}>;

export type { Variants as EntryVariants };

/**
 * One key's place in a dict, as Rust's `HashMap::entry` gives it:
 * `Occupied` when the dict has the key, `Vacant` when it doesn't. Insert-
 * or-update is then one `match`, or a helper such as `orInsert`,
 * `orInsertWith` or `andModify`, instead of `has`, `get` and `insert`.
 *
 * An entry acts on its dict at once, and **switches in place** as it does:
 * inserting through a `Vacant` entry makes it `Occupied`, and removing
 * through an `Occupied` one makes it `Vacant`. Get one from
 * `entry(dict, key)` and change the dict only through it while you hold
 * it: an operation on an entry that a change made elsewhere left stale (an
 * `Occupied` entry whose key is gone, a `Vacant` one whose key is back)
 * panics, the way Rust's borrow checker would have refused the change.
 *
 * An entry writes to a mutable dict, so it is invariant in `K` and `V`.
 *
 * @template K The type of the dict's keys
 * @template V The type of the dict's values
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { dict } from "@sekhmet/collections/dict";
 *
 * const seen = dict<string, number>();
 * const said = match(seen.entry("ada"))({
 * 	Occupied: () => "seen before",
 * 	Vacant: ({ key }) => `first time for ${key}`,
 * });
 *
 * assertEquals(said, "first time for ada");
 * ```
 */
export class Entry<in out K, in out V> extends Enum<Variants<K, V>> {}

/**
 * An entry for a key the dict has. Prefer `entry(dict, key)`, which picks
 * the variant from the dict; an `Occupied` entry for a missing key is
 * stale from the start, so operating on it panics.
 *
 * @template K The type of the dict's keys
 * @template V The type of the dict's values
 * @param occupied The dict, and the key it has
 * @returns The `Occupied` entry
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { fromEntries } from "@sekhmet/collections/dict";
 * import { isOccupied, Occupied } from "@sekhmet/collections/entry/mini";
 *
 * const ports = fromEntries([["http", 80]]);
 *
 * assertEquals(isOccupied(Occupied({ dict: ports, key: "http" })), true);
 * ```
 */
export function Occupied<K, V>(occupied: EntrySlot<K, V>): Entry<K, V> {
	return new Entry<K, V>("Occupied", occupied);
}

/**
 * An entry for a key the dict doesn't have. Prefer `entry(dict, key)`,
 * which picks the variant from the dict; a `Vacant` entry for a key the
 * dict has is stale from the start, so operating on it panics.
 *
 * @template K The type of the dict's keys
 * @template V The type of the dict's values
 * @param vacant The dict, and the key it lacks
 * @returns The `Vacant` entry
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { dict } from "@sekhmet/collections/dict";
 * import { isVacant, Vacant } from "@sekhmet/collections/entry/mini";
 *
 * const ports = dict<string, number>();
 * assertEquals(isVacant(Vacant({ dict: ports, key: "http" })), true);
 * ```
 */
export function Vacant<K, V>(vacant: EntrySlot<K, V>): Entry<K, V> {
	return new Entry<K, V>("Vacant", vacant);
}
