/**
 * Getting a variant's slot out of an entry: for `Occupied` and `Vacant`,
 * `expect…` and `unwrap…` return the slot it holds and panic otherwise, and
 * `unwrap…Or` and `unwrap…OrElse` take a fallback. They read the variant
 * only, never the dict, so a stale entry doesn't panic here.
 *
 * @module
 */

import { assertIsolated, match, union } from "@sekhmet/enum/core/mini";
import type { Entry, EntrySlot } from "./core.ts";

/**
 * Returns the slot of `Occupied`, or panics with `message` otherwise.
 *
 * @template K The type of the dict's keys
 * @template V The type of the dict's values
 * @param self The entry to unwrap
 * @param message The panic's message if it is not `Occupied`
 * @returns The dict and the key
 * @throws {Error} With `message`, if it is `Vacant`
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { fromEntries } from "@sekhmet/collections/dict";
 * import { expectOccupied } from "@sekhmet/collections/entry/mini";
 *
 * const ports = fromEntries([["http", 80]]);
 *
 * assertEquals(expectOccupied(ports.entry("http"), "http is configured").key, "http");
 * assertThrows(() => expectOccupied(ports.entry("ftp"), "ftp is configured"), Error, "ftp is configured");
 * ```
 */
export function expectOccupied<K, V>(
	self: Entry<K, V>,
	message: string,
): EntrySlot<K, V> {
	assertIsolated(self, "Occupied", message);

	return union(self);
}

/**
 * Returns the slot of `Occupied`, or panics otherwise. Prefer
 * {@linkcode expectOccupied}, whose message says why it should be
 * `Occupied`.
 *
 * @template K The type of the dict's keys
 * @template V The type of the dict's values
 * @param self The entry to unwrap
 * @returns The dict and the key
 * @throws {Error} "Entry unwrapOccupied failed!", if it is `Vacant`
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { fromEntries } from "@sekhmet/collections/dict";
 * import { unwrapOccupied } from "@sekhmet/collections/entry/mini";
 *
 * const ports = fromEntries([["http", 80]]);
 *
 * assertEquals(unwrapOccupied(ports.entry("http")).key, "http");
 * assertThrows(() => unwrapOccupied(ports.entry("ftp")), Error, "Entry unwrapOccupied failed!");
 * ```
 */
export function unwrapOccupied<K, V>(self: Entry<K, V>): EntrySlot<K, V> {
	return expectOccupied(self, "Entry unwrapOccupied failed!");
}

/**
 * Returns the slot of `Occupied`, or `fallback` otherwise.
 *
 * @template K The type of the dict's keys
 * @template V The type of the dict's values
 * @param self The entry to unwrap
 * @param fallback The slot to return if it is `Vacant`
 * @returns The `Occupied` slot, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { fromEntries } from "@sekhmet/collections/dict";
 * import { unwrapOccupiedOr } from "@sekhmet/collections/entry/mini";
 *
 * const ports = fromEntries([["http", 80]]);
 * const fallback = { dict: ports, key: "http" };
 *
 * assertEquals(unwrapOccupiedOr(ports.entry("ftp"), fallback).key, "http");
 * ```
 */
export function unwrapOccupiedOr<K, V>(
	self: Entry<K, V>,
	fallback: EntrySlot<K, V>,
): EntrySlot<K, V> {
	return match(self)({
		Occupied: (slot) => slot,
		Vacant: () => fallback,
	});
}

/**
 * Returns the slot of `Occupied`, or computes one from the `Vacant` slot
 * otherwise.
 *
 * @template K The type of the dict's keys
 * @template V The type of the dict's values
 * @param self The entry to unwrap
 * @param fallback Computes the slot from the `Vacant` one
 * @returns The `Occupied` slot, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { fromEntries } from "@sekhmet/collections/dict";
 * import { unwrapOccupiedOrElse } from "@sekhmet/collections/entry/mini";
 *
 * const ports = fromEntries([["http", 80]]);
 * const slot = unwrapOccupiedOrElse(ports.entry("ftp"), ({ dict }) => ({ dict, key: "http" }));
 *
 * assertEquals(slot.key, "http");
 * ```
 */
export function unwrapOccupiedOrElse<K, V>(
	self: Entry<K, V>,
	fallback: (vacant: EntrySlot<K, V>) => EntrySlot<K, V>,
): EntrySlot<K, V> {
	return match(self)({
		Occupied: (slot) => slot,
		Vacant: fallback,
	});
}

/**
 * Returns the slot of `Vacant`, or panics with `message` otherwise.
 *
 * @template K The type of the dict's keys
 * @template V The type of the dict's values
 * @param self The entry to unwrap
 * @param message The panic's message if it is not `Vacant`
 * @returns The dict and the key
 * @throws {Error} With `message`, if it is `Occupied`
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { fromEntries } from "@sekhmet/collections/dict";
 * import { expectVacant } from "@sekhmet/collections/entry/mini";
 *
 * const ports = fromEntries([["http", 80]]);
 *
 * assertEquals(expectVacant(ports.entry("ftp"), "ftp is new").key, "ftp");
 * assertThrows(() => expectVacant(ports.entry("http"), "http is new"), Error, "http is new");
 * ```
 */
export function expectVacant<K, V>(
	self: Entry<K, V>,
	message: string,
): EntrySlot<K, V> {
	assertIsolated(self, "Vacant", message);

	return union(self);
}

/**
 * Returns the slot of `Vacant`, or panics otherwise. Prefer
 * {@linkcode expectVacant}, whose message says why it should be `Vacant`.
 *
 * @template K The type of the dict's keys
 * @template V The type of the dict's values
 * @param self The entry to unwrap
 * @returns The dict and the key
 * @throws {Error} "Entry unwrapVacant failed!", if it is `Occupied`
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { fromEntries } from "@sekhmet/collections/dict";
 * import { unwrapVacant } from "@sekhmet/collections/entry/mini";
 *
 * const ports = fromEntries([["http", 80]]);
 *
 * assertEquals(unwrapVacant(ports.entry("ftp")).key, "ftp");
 * assertThrows(() => unwrapVacant(ports.entry("http")), Error, "Entry unwrapVacant failed!");
 * ```
 */
export function unwrapVacant<K, V>(self: Entry<K, V>): EntrySlot<K, V> {
	return expectVacant(self, "Entry unwrapVacant failed!");
}

/**
 * Returns the slot of `Vacant`, or `fallback` otherwise.
 *
 * @template K The type of the dict's keys
 * @template V The type of the dict's values
 * @param self The entry to unwrap
 * @param fallback The slot to return if it is `Occupied`
 * @returns The `Vacant` slot, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { fromEntries } from "@sekhmet/collections/dict";
 * import { unwrapVacantOr } from "@sekhmet/collections/entry/mini";
 *
 * const ports = fromEntries([["http", 80]]);
 * const fallback = { dict: ports, key: "ftp" };
 *
 * assertEquals(unwrapVacantOr(ports.entry("http"), fallback).key, "ftp");
 * ```
 */
export function unwrapVacantOr<K, V>(
	self: Entry<K, V>,
	fallback: EntrySlot<K, V>,
): EntrySlot<K, V> {
	return match(self)({
		Occupied: () => fallback,
		Vacant: (slot) => slot,
	});
}

/**
 * Returns the slot of `Vacant`, or computes one from the `Occupied` slot
 * otherwise.
 *
 * @template K The type of the dict's keys
 * @template V The type of the dict's values
 * @param self The entry to unwrap
 * @param fallback Computes the slot from the `Occupied` one
 * @returns The `Vacant` slot, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { fromEntries } from "@sekhmet/collections/dict";
 * import { unwrapVacantOrElse } from "@sekhmet/collections/entry/mini";
 *
 * const ports = fromEntries([["http", 80]]);
 * const slot = unwrapVacantOrElse(ports.entry("http"), ({ dict }) => ({ dict, key: "ftp" }));
 *
 * assertEquals(slot.key, "ftp");
 * ```
 */
export function unwrapVacantOrElse<K, V>(
	self: Entry<K, V>,
	fallback: (occupied: EntrySlot<K, V>) => EntrySlot<K, V>,
): EntrySlot<K, V> {
	return match(self)({
		Occupied: fallback,
		Vacant: (slot) => slot,
	});
}
