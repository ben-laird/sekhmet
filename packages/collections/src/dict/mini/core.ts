/**
 * The {@linkcode Dict} class, its params, and its empty constructors:
 * `dict`, which compares keys as `Map` does, and `keyedBy`, which compares
 * them by a projection.
 *
 * @module
 */

import { getStructParams, Struct } from "@sekhmet/primordials/struct";
import { write } from "../records.ts";

/**
 * What a key projection maps a key to: a primitive, which a native `Map`
 * compares by value (SameValueZero), so two keys with the same identity
 * are the same key.
 */
export type KeyIdentity =
	| string
	| number
	| bigint
	| boolean
	| symbol
	| null
	| undefined;
// {}

/** One entry of a {@linkcode Dict}: the key it was first inserted with, and its value. */
export interface DictRecord<K, V> {
	/** The key the entry was first inserted with */
	readonly key: K;
	/** The entry's current value */
	value: V;
}

/** What a {@linkcode Dict} wraps. */
export interface DictParams<K, V> {
	/** The native map the dict owns, keyed by each key's identity */
	readonly records: Map<unknown, DictRecord<K, V>>;
	/**
	 * A key's identity: the key itself for `dict()`, or the projection
	 * given to `keyedBy`
	 */
	readonly identify: (key: K) => unknown;
}

/**
 * A mutable map from keys to values whose reads say "maybe" with an
 * `Option` instead of `undefined`: `get` and `remove` return `Option<V>`,
 * `insert` returns the value it replaced as an `Option<V>`, and `entry`
 * returns an `Entry` enum, `Occupied | Vacant`, for insert-or-update. It
 * wraps a private native `Map`.
 *
 * Keys are compared by their **identity**. For `dict()`, `fromMap` and
 * `fromEntries` that is the key itself, compared as `Map` compares keys
 * (SameValueZero: objects by reference). For `keyedBy({ key })` it is the
 * projection `key`, a primitive, so keys that project the same are the same
 * key: value equality on a native `Map`. Each entry keeps the key it was
 * first inserted with; inserting under an equal key replaces only the value.
 *
 * A dict is mutable, so it is invariant in `K` and `V`. It iterates its
 * `[key, value]` pairs in insertion order with `for…of`.
 *
 * @template K The type of the keys
 * @template V The type of the values
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { dict, get, insert } from "@sekhmet/collections/dict/mini";
 *
 * const ages = dict<string, number>();
 *
 * assertEquals(isNone(insert(ages, { key: "ada", value: 36 })), true);
 * assertEquals(unwrap(insert(ages, { key: "ada", value: 37 })), 36);
 * assertEquals(unwrap(get(ages, "ada")), 37);
 * assertEquals([...ages], [["ada", 37]]);
 * ```
 */
export class Dict<in out K, in out V> extends Struct<DictParams<K, V>> {
	/**
	 * The dict's `[key, value]` pairs, in insertion order.
	 *
	 * @returns A generator of fresh pairs
	 */
	*[Symbol.iterator](): Generator<[K, V], void, undefined> {
		for (const { key, value } of getStructParams(this).records.values()) {
			yield [key, value];
		}
	}
}

/**
 * An empty dict that compares keys as `Map` does: primitives by value,
 * objects by reference.
 *
 * @template K The type of the keys
 * @template V The type of the values
 * @returns A new, empty dict
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { dict, len } from "@sekhmet/collections/dict/mini";
 *
 * const empty = dict<string, number>();
 * assertEquals(len(empty), 0);
 * ```
 */
export function dict<K, V>(): Dict<K, V> {
	return new Dict<K, V>({ records: new Map(), identify: (key) => key });
}

/** How {@linkcode keyedBy} compares keys, and what it starts with. */
export interface KeyedByOptions<K, V> {
	/**
	 * A key's identity: keys that project to the same primitive are the
	 * same key. It must be pure, and stable for as long as the key is in
	 * the dict.
	 */
	readonly key: (key: K) => KeyIdentity;
	/** The entries to start with, inserted in order (a later one wins) */
	readonly entries?: Iterable<readonly [K, V]>;
}

/**
 * A dict that compares keys by a projection, giving value equality for
 * keys that a native `Map` would compare by reference. The dict still
 * stores in a native `Map`, keyed by the projection, and keeps each
 * entry's original key beside its value.
 *
 * @template K The type of the keys
 * @template V The type of the values
 * @param options The projection, and optionally the entries to start with
 * @returns A new dict keyed by the projection
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { unwrap } from "@sekhmet/enum/option/mini";
 * import { get, insert, keyedBy, len } from "@sekhmet/collections/dict/mini";
 *
 * interface Point {
 * 	readonly x: number;
 * 	readonly y: number;
 * }
 *
 * const names = keyedBy<Point, string>({ key: ({ x, y }) => `${x},${y}` });
 * insert(names, { key: { x: 0, y: 0 }, value: "origin" });
 *
 * assertEquals(unwrap(get(names, { x: 0, y: 0 })), "origin");
 * assertEquals(len(names), 1);
 * ```
 */
export function keyedBy<K, V>(options: KeyedByOptions<K, V>): Dict<K, V> {
	const { key: identify, entries = [] } = options;
	const params: DictParams<K, V> = { records: new Map(), identify };
	for (const [key, value] of entries) write({ params, key, value });
	return new Dict<K, V>(params);
}
