/**
 * Internal: what a store accepts, and how it takes it in. Plain data
 * (primitives, plain objects and dense arrays of own enumerable data
 * properties) is validated and cloned on entry into frozen nodes, and a
 * path names where a value sits, from the root `$`.
 *
 * The built-ins are read once, at load (access tiers, rule 7), and no
 * function read off the caller's data is ever called: the clone reads
 * descriptors and rejects accessors.
 *
 * @module
 */

import { notPlainData } from "../issues.ts";

const {
	create,
	defineProperty,
	freeze,
	getOwnPropertyDescriptor,
	getPrototypeOf,
	hasOwn,
} = Object;
const { isArray } = Array;
const { ownKeys } = Reflect;
const { stringify } = JSON;
const OBJECT_PROTOTYPE: object = Object.prototype;
const ARRAY_PROTOTYPE: object = Array.prototype;

/** The prototypes a store names when it refuses an instance of one. */
const NAMED_PROTOTYPES: readonly (readonly [object, string])[] = freeze([
	freeze([Map.prototype, "a Map"] as const),
	freeze([Set.prototype, "a Set"] as const),
	freeze([WeakMap.prototype, "a WeakMap"] as const),
	freeze([WeakSet.prototype, "a WeakSet"] as const),
	freeze([Date.prototype, "a Date"] as const),
	freeze([RegExp.prototype, "a RegExp"] as const),
	freeze([Promise.prototype, "a Promise"] as const),
]);

/** A key that reads as a property name after a dot. */
const IDENTIFIER: RegExp = /^[A-Za-z_$][\w$]*$/;

/** An array index's canonical form. */
const INDEX: RegExp = /^(?:0|[1-9]\d*)$/;

/** The largest array length. */
const MAX_LENGTH = 2 ** 32 - 1;

/** The path of a store's root. */
export const ROOT_PATH = "$";

/**
 * Whether a value is an object, so a node of the tree rather than a leaf.
 *
 * @param value Any value
 * @returns Whether it is a non-null object
 */
export function isNode(value: unknown): value is object {
	return typeof value === "object" && value !== null;
}

/**
 * Whether a key is an array index.
 *
 * @param key A property key
 * @returns Whether it is a canonical index below the largest length
 */
export function isIndex(key: string): boolean {
	return INDEX.test(key) && Number(key) < MAX_LENGTH;
}

/**
 * The path of a child: `$.cart`, `$.items[2]`, `$["odd key"]`, and a
 * symbol key as `$[Symbol(s)]`.
 *
 * @param options The parent's path, the key, and whether the parent is an
 *   array
 * @returns The child's path
 */
export function childPath({
	path,
	key,
	inArray,
}: {
	readonly path: string;
	readonly key: string | symbol;
	readonly inArray: boolean;
}): string {
	if (typeof key === "symbol") return `${path}[${String(key)}]`;
	if (inArray && isIndex(key)) return `${path}[${key}]`;
	if (IDENTIFIER.test(key)) return `${path}.${key}`;
	return `${path}[${stringify(key)}]`;
}

/**
 * Puts a plain data property on a node being built, enumerable, writable
 * and configurable, as an assignment would, without running a setter (a
 * `__proto__` key stays a key).
 *
 * @param options The node, the key, and the value
 */
export function put({
	node,
	key,
	value,
}: {
	readonly node: object;
	readonly key: string;
	readonly value: unknown;
}): void {
	if (key === "length" && isArray(node)) {
		defineProperty(node, key, { value });
		return;
	}
	defineProperty(node, key, {
		value,
		writable: true,
		enumerable: true,
		configurable: true,
	});
}

/**
 * An empty node shaped like `like`: an array, or an object with its
 * prototype.
 *
 * @param like The node to match
 * @returns A new, mutable, empty node
 */
export function emptyLike(like: object): object {
	if (isArray(like)) return [];
	return create(getPrototypeOf(like));
}

/**
 * Freezes a node built by the store, after checking that an array is
 * dense.
 *
 * @param options The node, and its path
 * @returns The node, frozen
 * @throws {Panic} `atum/NotPlainData` for a sparse array
 */
export function seal({
	node,
	path,
}: {
	readonly node: object;
	readonly path: string;
}): object {
	if (isArray(node)) {
		for (let index = 0; index < node.length; index++) {
			if (!hasOwn(node, index)) {
				notPlainData({
					path: childPath({ path, key: `${index}`, inArray: true }),
					found: "a hole in an array",
				});
			}
		}
	}
	return freeze(node);
}

/**
 * Validates `value` as plain data and clones it into frozen nodes, so the
 * store shares nothing with the caller: not an alias, a Proxy or a getter.
 * A DAG comes out a tree, each occurrence its own copy.
 *
 * @param options The value, and where it is going
 * @returns The value itself if a primitive, or a frozen clone
 * @throws {Panic} `atum/NotPlainData` with the path and what was found,
 *   for anything that isn't plain data
 */
export function cloneData({
	value,
	path,
}: {
	readonly value: unknown;
	readonly path: string;
}): unknown {
	return cloneWithin({ value, path, ancestors: new Set() });
}

/** One own data property of a plain node, and where it sits. */
export interface PlainEntry {
	/** Its key. */
	readonly key: string;
	/** Its value, read from its descriptor, never through a getter. */
	readonly value: unknown;
	/** Its path, from `$`. */
	readonly path: string;
}

/** One level of a plain node: its own data properties, and an array's length. */
export interface PlainLevel {
	/** Its own data properties, an array's `length` left out. */
	readonly entries: readonly PlainEntry[];
	/** An array's length, or `undefined` for an object. */
	readonly length: number | undefined;
}

/**
 * Validates one level of a value as a plain node (a plain prototype, own
 * enumerable string-keyed data properties, an array's keys indices) and
 * reads its properties from their descriptors.
 *
 * @param options The object, and its path
 * @returns Its entries, and an array's length
 * @throws {Panic} `atum/NotPlainData` for anything that isn't plain
 */
export function plainLevel({
	value,
	path,
}: {
	readonly value: object;
	readonly path: string;
}): PlainLevel {
	const array = isArray(value);
	const prototype: unknown = getPrototypeOf(value);
	if (!isPlainPrototype({ prototype, array })) {
		return notPlainData({ path, found: describe(prototype) });
	}
	const entries: PlainEntry[] = [];
	for (const key of ownKeys(value)) {
		if (typeof key === "symbol") {
			notPlainData({ path, found: "a symbol key" });
		}
		if (array && key === "length") continue;
		const at = childPath({ path, key, inArray: array });
		if (array && !isIndex(key)) {
			notPlainData({ path: at, found: "a non-index key on an array" });
		}
		const descriptor = getOwnPropertyDescriptor(value, key);
		// A Proxy may report a key it then denies having
		if (descriptor === undefined) continue;
		if (!hasOwn(descriptor, "value")) {
			notPlainData({ path: at, found: "an accessor" });
		}
		if (descriptor.enumerable !== true) {
			notPlainData({ path: at, found: "a non-enumerable property" });
		}
		entries.push({ key, value: descriptor.value, path: at });
	}
	if (!array) return { entries, length: undefined };
	const length: unknown = getOwnPropertyDescriptor(value, "length")?.value;
	return { entries, length: typeof length === "number" ? length : 0 };
}

/** Clones one value, with the objects above it, to catch a cycle. */
function cloneWithin({
	value,
	path,
	ancestors,
}: {
	readonly value: unknown;
	readonly path: string;
	readonly ancestors: Set<object>;
}): unknown {
	if (typeof value === "symbol") {
		return notPlainData({ path, found: "a symbol" });
	}
	if (typeof value === "function") {
		return notPlainData({ path, found: "a function" });
	}
	if (!isNode(value)) return value;
	if (ancestors.has(value)) return notPlainData({ path, found: "a cycle" });
	const level = plainLevel({ value, path });
	ancestors.add(value);
	try {
		const copy = emptyLike(value);
		for (const entry of level.entries) {
			put({
				node: copy,
				key: entry.key,
				value: cloneWithin({ value: entry.value, path: entry.path, ancestors }),
			});
		}
		if (level.length !== undefined && level.length > 0) {
			put({ node: copy, key: "length", value: level.length });
		}
		return seal({ node: copy, path });
	} finally {
		ancestors.delete(value);
	}
}

/** Whether a prototype is a plain array's, or a plain object's (or none). */
function isPlainPrototype({
	prototype,
	array,
}: {
	readonly prototype: unknown;
	readonly array: boolean;
}): boolean {
	if (array) return prototype === ARRAY_PROTOTYPE;
	return prototype === OBJECT_PROTOTYPE || prototype === null;
}

/** Names what an object with this prototype is, for a refusal. */
function describe(prototype: unknown): string {
	for (const [known, name] of NAMED_PROTOTYPES) {
		if (prototype === known) return name;
	}
	return "a class instance";
}
