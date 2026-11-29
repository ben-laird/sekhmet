/**
 * Testing an entry: `isOccupied` and `isVacant`, each with an `…And` form
 * that also tests the value (`Occupied`) or the key (`Vacant`).
 *
 * @module
 */

import {
	type Enum,
	type Isolate,
	isolate,
	union,
} from "@sekhmet/enum/core/mini";
import { occupiedRecord } from "../slot.ts";
import type { Entry, EntryVariants } from "./core.ts";

/**
 * Checks whether the dict had the key when the entry was made (or last
 * switched).
 *
 * Narrows the variant, so its slot can be read directly.
 *
 * @template K The type of the dict's keys
 * @template V The type of the dict's values
 * @param self The entry to check
 * @returns Whether it is `Occupied`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { fromEntries } from "@sekhmet/collections/dict";
 * import { isOccupied } from "@sekhmet/collections/entry/mini";
 *
 * const ports = fromEntries([["http", 80]]);
 *
 * assertEquals(isOccupied(ports.entry("http")), true);
 * assertEquals(isOccupied(ports.entry("ftp")), false);
 * ```
 */
export function isOccupied<K, V>(
	self: Entry<K, V>,
): self is Enum<Isolate<EntryVariants<K, V>, "Occupied">> & Entry<K, V> {
	return isolate(self, "Occupied");
}

/**
 * Checks whether the entry is `Occupied` and its current value satisfies
 * a predicate, narrowing the variant when it does.
 *
 * @template K The type of the dict's keys
 * @template V The type of the dict's values
 * @param self The entry to check
 * @param predicate Tests the value under the key
 * @returns Whether it is `Occupied` and the predicate holds
 * @throws {Panic} `Panic (Invariant)` when an `Occupied` entry is stale
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { fromEntries } from "@sekhmet/collections/dict";
 * import { isOccupiedAnd } from "@sekhmet/collections/entry/mini";
 *
 * const ports = fromEntries([["http", 80]]);
 *
 * assertEquals(isOccupiedAnd(ports.entry("http"), (port) => port < 1024), true);
 * assertEquals(isOccupiedAnd(ports.entry("ftp"), (port) => port < 1024), false);
 * ```
 */
export function isOccupiedAnd<K, V>(
	self: Entry<K, V>,
	predicate: (value: V) => boolean,
): self is Enum<Isolate<EntryVariants<K, V>, "Occupied">> & Entry<K, V> {
	if (!isOccupied(self)) return false;
	return predicate(occupiedRecord(union(self)).value);
}

/**
 * Checks whether the dict lacked the key when the entry was made (or last
 * switched).
 *
 * Narrows the variant, so its slot can be read directly.
 *
 * @template K The type of the dict's keys
 * @template V The type of the dict's values
 * @param self The entry to check
 * @returns Whether it is `Vacant`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { dict } from "@sekhmet/collections/dict";
 * import { isVacant } from "@sekhmet/collections/entry/mini";
 *
 * const ports = dict<string, number>();
 * assertEquals(isVacant(ports.entry("http")), true);
 * ```
 */
export function isVacant<K, V>(
	self: Entry<K, V>,
): self is Enum<Isolate<EntryVariants<K, V>, "Vacant">> & Entry<K, V> {
	return isolate(self, "Vacant");
}

/**
 * Checks whether the entry is `Vacant` and its key satisfies a predicate,
 * narrowing the variant when it does.
 *
 * @template K The type of the dict's keys
 * @template V The type of the dict's values
 * @param self The entry to check
 * @param predicate Tests the key the entry was made for
 * @returns Whether it is `Vacant` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { dict } from "@sekhmet/collections/dict";
 * import { isVacantAnd } from "@sekhmet/collections/entry/mini";
 *
 * const ports = dict<string, number>();
 *
 * assertEquals(isVacantAnd(ports.entry("http"), (key) => key.startsWith("h")), true);
 * ```
 */
export function isVacantAnd<K, V>(
	self: Entry<K, V>,
	predicate: (key: K) => boolean,
): self is Enum<Isolate<EntryVariants<K, V>, "Vacant">> & Entry<K, V> {
	if (!isVacant(self)) return false;
	return predicate(union(self).key);
}
