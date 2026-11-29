/**
 * Reading and writing a dict's native map by key identity: the one place
 * that knows a record is stored under `identify(key)`.
 *
 * @module
 */

import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import { getStructParams } from "@sekhmet/primordials/struct";
import type { Dict, DictParams, DictRecord } from "./mini/core.ts";

/** A dict's params, which only the dict's own functions touch. */
export function paramsOf<K, V>(dict: Dict<K, V>): DictParams<K, V> {
	return getStructParams(dict);
}

/** The record stored under a key's identity, if there is one. */
export function lookup<K, V>({
	params,
	key,
}: {
	readonly params: DictParams<K, V>;
	readonly key: K;
}): DictRecord<K, V> | undefined {
	return params.records.get(params.identify(key));
}

/**
 * Writes a value under a key's identity, keeping the stored key when there
 * is one, and returns the value it replaced.
 */
export function write<K, V>({
	params,
	key,
	value,
}: {
	readonly params: DictParams<K, V>;
	readonly key: K;
	readonly value: V;
}): Option<V> {
	const identity = params.identify(key);
	const record = params.records.get(identity);
	if (record === undefined) {
		params.records.set(identity, { key, value });
		return None();
	}
	const previous = record.value;
	record.value = value;
	return Some(previous);
}

/** Deletes the record under a key's identity, returning its value. */
export function erase<K, V>({
	params,
	key,
}: {
	readonly params: DictParams<K, V>;
	readonly key: K;
}): Option<V> {
	const identity = params.identify(key);
	const record = params.records.get(identity);
	if (record === undefined) return None();
	params.records.delete(identity);
	return Some(record.value);
}
