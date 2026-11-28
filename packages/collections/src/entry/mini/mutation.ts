/**
 * Changing a dict through an entry, which switches in place as it does:
 * the Rust-style helpers `orInsert`, `orInsertWith`, `orInsertWithKey` and
 * `andModify`, and `insert` and `remove`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import { erase, paramsOf, write } from "@/src/dict/records.ts";
import {
	assertVacant,
	becomeOccupied,
	becomeVacant,
	occupiedRecord,
} from "../slot.ts";
import type { Entry, EntrySlot } from "./core.ts";

/** Inserts through a `Vacant` entry, switching it to `Occupied`. */
function fill<K, V>({
	entry,
	slot,
	value,
}: {
	readonly entry: Entry<K, V>;
	readonly slot: EntrySlot<K, V>;
	readonly value: V;
}): V {
	assertVacant(slot);
	write({ params: paramsOf(slot.dict), key: slot.key, value });
	becomeOccupied({ entry, slot });
	return value;
}

/**
 * The value under the key, inserting `value` first if the entry is
 * `Vacant` (which switches it to `Occupied`).
 *
 * @template K The type of the dict's keys
 * @template V The type of the dict's values
 * @param self The entry to fill
 * @param value The value to insert when the key is missing
 * @returns The value now under the key
 * @throws {Panic} `Panic (Invariant)` when the entry is stale
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { unwrap } from "@sekhmet/enum/option/mini";
 * import { dict } from "@sekhmet/collections/dict";
 * import { orInsert } from "@sekhmet/collections/entry/mini";
 *
 * const ports = dict<string, number>();
 *
 * assertEquals(orInsert(ports.entry("http"), 80), 80);
 * assertEquals(orInsert(ports.entry("http"), 8080), 80);
 * assertEquals(unwrap(ports.get("http")), 80);
 * ```
 */
export function orInsert<K, V>(self: Entry<K, V>, value: V): V {
	return match(self)({
		Occupied: (slot) => occupiedRecord(slot).value,
		Vacant: (slot) => fill({ entry: self, slot, value }),
	});
}

/**
 * The value under the key, inserting `make()` first if the entry is
 * `Vacant`. `make` runs only then, so it suits a value that is costly to
 * build.
 *
 * @template K The type of the dict's keys
 * @template V The type of the dict's values
 * @param self The entry to fill
 * @param make Builds the value to insert when the key is missing
 * @returns The value now under the key
 * @throws {Panic} `Panic (Invariant)` when the entry is stale
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { dict } from "@sekhmet/collections/dict";
 * import { orInsertWith } from "@sekhmet/collections/entry/mini";
 *
 * const groups = dict<string, string[]>();
 * orInsertWith(groups.entry("a"), () => []).push("ada");
 * orInsertWith(groups.entry("a"), () => []).push("alan");
 *
 * assertEquals([...groups], [["a", ["ada", "alan"]]]);
 * ```
 */
export function orInsertWith<K, V>(self: Entry<K, V>, make: () => V): V {
	return match(self)({
		Occupied: (slot) => occupiedRecord(slot).value,
		Vacant: (slot) => fill({ entry: self, slot, value: make() }),
	});
}

/**
 * The value under the key, inserting `make(key)` first if the entry is
 * `Vacant`, where `key` is the key the entry was made for.
 *
 * @template K The type of the dict's keys
 * @template V The type of the dict's values
 * @param self The entry to fill
 * @param make Builds the value to insert from the key, when it is missing
 * @returns The value now under the key
 * @throws {Panic} `Panic (Invariant)` when the entry is stale
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { dict } from "@sekhmet/collections/dict";
 * import { orInsertWithKey } from "@sekhmet/collections/entry/mini";
 *
 * const lengths = dict<string, number>();
 *
 * assertEquals(orInsertWithKey(lengths.entry("ada"), (name) => name.length), 3);
 * ```
 */
export function orInsertWithKey<K, V>(
	self: Entry<K, V>,
	make: (key: K) => V,
): V {
	return match(self)({
		Occupied: (slot) => occupiedRecord(slot).value,
		Vacant: (slot) => fill({ entry: self, slot, value: make(slot.key) }),
	});
}

/**
 * Replaces the value under the key with `modify(value)` if the entry is
 * `Occupied`, and does nothing if it is `Vacant`. It returns the entry, so
 * an insert-or-update reads `orInsert(andModify(entry, f), initial)`.
 *
 * @template K The type of the dict's keys
 * @template V The type of the dict's values
 * @param self The entry to modify
 * @param modify Computes the new value from the current one
 * @returns The same entry
 * @throws {Panic} `Panic (Invariant)` when the entry is stale
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { dict } from "@sekhmet/collections/dict";
 * import { andModify, orInsert } from "@sekhmet/collections/entry/mini";
 *
 * const counts = dict<string, number>();
 * for (const word of ["a", "b", "a"]) {
 * 	orInsert(andModify(counts.entry(word), (n) => n + 1), 1);
 * }
 *
 * assertEquals([...counts], [["a", 2], ["b", 1]]);
 * ```
 */
export function andModify<K, V>(
	self: Entry<K, V>,
	modify: (value: V) => V,
): Entry<K, V> {
	match(self)({
		Occupied: (slot) => {
			const record = occupiedRecord(slot);
			record.value = modify(record.value);
		},
		Vacant: (slot) => assertVacant(slot),
	});
	return self;
}

/**
 * Stores a value under the key whichever the variant, switching a
 * `Vacant` entry to `Occupied`, and returns the value it replaced.
 *
 * @template K The type of the dict's keys
 * @template V The type of the dict's values
 * @param self The entry to write through
 * @param value The value to store
 * @returns `Some` of the value replaced, or `None` when it was `Vacant`
 * @throws {Panic} `Panic (Invariant)` when the entry is stale
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { dict } from "@sekhmet/collections/dict";
 * import { insert, isOccupied } from "@sekhmet/collections/entry/mini";
 *
 * const ports = dict<string, number>();
 * const http = ports.entry("http");
 *
 * assertEquals(isNone(insert(http, 80)), true);
 * assertEquals(isOccupied(http), true);
 * assertEquals(unwrap(insert(http, 8080)), 80);
 * ```
 */
export function insert<K, V>(self: Entry<K, V>, value: V): Option<V> {
	return match(self)({
		Occupied: (slot) => {
			const record = occupiedRecord(slot);
			const previous = record.value;
			record.value = value;
			return Some(previous);
		},
		Vacant: (slot) => {
			fill({ entry: self, slot, value });
			return None<V>();
		},
	});
}

/**
 * Removes the key from the dict if the entry is `Occupied`, switching it
 * to `Vacant`, and returns the value it held.
 *
 * @template K The type of the dict's keys
 * @template V The type of the dict's values
 * @param self The entry to remove through
 * @returns `Some` of the removed value, or `None` when it was `Vacant`
 * @throws {Panic} `Panic (Invariant)` when the entry is stale
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { fromEntries } from "@sekhmet/collections/dict";
 * import { isVacant, remove } from "@sekhmet/collections/entry/mini";
 *
 * const ports = fromEntries([["http", 80]]);
 * const http = ports.entry("http");
 *
 * assertEquals(unwrap(remove(http)), 80);
 * assertEquals(isVacant(http), true);
 * assertEquals(ports.has("http"), false);
 * assertEquals(isNone(remove(http)), true);
 * ```
 */
export function remove<K, V>(self: Entry<K, V>): Option<V> {
	return match(self)({
		Occupied: (slot) => {
			occupiedRecord(slot);
			const removed = erase({ params: paramsOf(slot.dict), key: slot.key });
			becomeVacant({ entry: self, slot });
			return removed;
		},
		Vacant: (slot) => {
			assertVacant(slot);
			return None<V>();
		},
	});
}
