/**
 * Acting on an entry's slot: checking the entry is not stale, and
 * switching it in place.
 *
 * @module
 */

import { getStructParams } from "@sekhmet/primordials/struct";
import { invariant } from "@sekhmet/workflow/invariant/invariant";
import type { DictRecord } from "@/src/dict/mini/core.ts";
import { lookup, paramsOf } from "@/src/dict/records.ts";
import type { Entry, EntrySlot } from "./mini/core.ts";

/** The record an `Occupied` entry points at; panics when it is stale. */
export function occupiedRecord<K, V>(slot: EntrySlot<K, V>): DictRecord<K, V> {
	const record = lookup({ params: paramsOf(slot.dict), key: slot.key });
	invariant(record !== undefined, {
		expectedBehavior:
			"an Occupied entry's key should still be in its dict: change the dict only through the entry while you hold it",
	});
	return record;
}

/** Checks a `Vacant` entry's key is still missing; panics when it is stale. */
export function assertVacant<K, V>(slot: EntrySlot<K, V>): void {
	const record = lookup({ params: paramsOf(slot.dict), key: slot.key });
	invariant(record === undefined, {
		expectedBehavior:
			"a Vacant entry's key should still be missing from its dict: change the dict only through the entry while you hold it",
	});
}

/** Switches an entry to `Occupied` in place. */
export function becomeOccupied<K, V>({
	entry,
	slot,
}: {
	readonly entry: Entry<K, V>;
	readonly slot: EntrySlot<K, V>;
}): void {
	getStructParams(entry).variant = ["Occupied", slot];
}

/** Switches an entry to `Vacant` in place. */
export function becomeVacant<K, V>({
	entry,
	slot,
}: {
	readonly entry: Entry<K, V>;
	readonly slot: EntrySlot<K, V>;
}): void {
	getStructParams(entry).variant = ["Vacant", slot];
}
