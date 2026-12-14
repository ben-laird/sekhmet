/**
 * Internal: an update's drafts. A draft is a Proxy over one node of the
 * tree that the recipe mutates as if it were the node: its first write
 * copies the node shallowly (its ancestors already copied, to hold it),
 * and marks it and its ancestors modified. Reading a child node drafts it
 * in place, so the same draft comes back on every read, and a draft moved
 * within its container is the same draft at its new index.
 *
 * An assigned value that isn't one of this update's drafts is validated
 * and cloned on entry (`plain.ts`), except a container rebuilt from the
 * draft it replaces (`d.items = d.items.filter(…)`, a spread, `concat`):
 * that becomes a draft continuing the replaced one, so its kept rows and
 * the list itself keep their lineage (S21). Every draft of an update shares one
 * session, and once the recipe returns every trap panics with
 * `atum/DraftEscaped`. Like a view, a draft's target is a mutable empty
 * shell, for the Proxy invariants.
 *
 * @module
 */

import { draftEscaped, notPlainData } from "../issues.ts";
import {
	childPath,
	cloneData,
	emptyLike,
	isIndex,
	isNode,
	type PlainLevel,
	plainLevel,
	put,
} from "./plain.ts";
import type { StoreRecord } from "./record.ts";

const { freeze, getPrototypeOf, hasOwn } = Object;
const { isArray } = Array;
const {
	deleteProperty: reflectDelete,
	get: reflectGet,
	has: reflectHas,
	ownKeys,
} = Reflect;
const { isInteger } = Number;
const ProxyConstructor = Proxy;

/** The largest array length. */
const MAX_LENGTH = 2 ** 32 - 1;

/** One update's drafts, live while its recipe runs. */
export interface Session {
	/** Whether the recipe is still running; every trap checks it. */
	live: boolean;
	/** Each of this update's drafts, by its proxy. */
	readonly drafts: WeakMap<object, DraftState>;
	/** The store's views, so a view assigned in is cloned from its node. */
	readonly views: WeakMap<object, StoreRecord>;
}

/** One draft: the node it began from, and its copy once it has one. */
export interface DraftState {
	/** The session it belongs to. */
	readonly session: Session;
	/** The frozen node it began from. */
	readonly base: object;
	/** The shallow, mutable copy, made on its first write or child read. */
	copy: object | undefined;
	/** Whether it, or anything under it, was written. */
	modified: boolean;
	/** The draft whose node held its base, or none for the root. */
	readonly parent: DraftState | undefined;
	/** Where its base sat when it was drafted, from `$`. */
	readonly path: string;
	/** The proxy the recipe holds. */
	readonly proxy: object;
	/** Whether a commit is building it now: meeting it again is a cycle. */
	visiting: boolean;
	/**
	 * For a container rebuilt from a draft it replaced, that draft (the one
	 * first drafted from its base): the drafts under it count as this one's.
	 */
	readonly continues: DraftState | undefined;
}

/**
 * A new, live session.
 *
 * @param views The store's views
 * @returns The session
 */
export function session(views: WeakMap<object, StoreRecord>): Session {
	return { live: true, drafts: new WeakMap(), views };
}

/**
 * Drafts a node.
 *
 * @param options The session, the node, the draft that holds it, its
 *   path, and the draft it continues, if it is a rebuilt container
 * @returns The draft
 */
export function draftOf({
	session,
	base,
	parent,
	path,
	continues,
}: {
	readonly session: Session;
	readonly base: object;
	readonly parent: DraftState | undefined;
	readonly path: string;
	readonly continues: DraftState | undefined;
}): DraftState {
	const shell = emptyLike(base);
	const holder: { state: DraftState | undefined } = { state: undefined };
	const proxy = new ProxyConstructor(
		shell,
		draftHandler(() => {
			if (holder.state === undefined) return draftEscaped();
			return holder.state;
		}),
	);
	const state: DraftState = {
		session,
		base,
		copy: undefined,
		modified: false,
		parent,
		path,
		proxy,
		visiting: false,
		continues,
	};
	holder.state = state;
	session.drafts.set(proxy, state);
	return state;
}

/** The node a draft reads now: its copy, or its base. */
function sourceOf(state: DraftState): object {
	return state.copy ?? state.base;
}

/** The draft's copy, made from its base on first need. */
function copyOf(state: DraftState): object {
	if (state.copy !== undefined) return state.copy;
	const copy = emptyLike(state.base);
	for (const key of ownKeys(state.base)) {
		if (typeof key === "symbol") continue;
		put({ node: copy, key, value: reflectGet(state.base, key) });
	}
	state.copy = copy;
	return copy;
}

/** Marks a draft and its ancestors modified. */
function markModified(state: DraftState): void {
	for (
		let at: DraftState | undefined = state;
		at !== undefined && !at.modified;
		at = at.parent
	) {
		at.modified = true;
	}
}

/** The path of a draft's child at `key`. */
function pathAt({
	state,
	key,
}: {
	readonly state: DraftState;
	readonly key: string | symbol;
}): string {
	return childPath({
		path: state.path,
		key,
		inArray: isArray(state.base),
	});
}

/**
 * What an own key of a draft reads as: a leaf, or a child's draft, made
 * in place on the first read.
 */
function readOwn({
	state,
	key,
}: {
	readonly state: DraftState;
	readonly key: string;
}): unknown {
	const value: unknown = reflectGet(sourceOf(state), key);
	if (!isNode(value) || state.session.drafts.has(value)) return value;
	const child = draftOf({
		session: state.session,
		base: value,
		parent: state,
		path: pathAt({ state, key }),
		continues: undefined,
	});
	put({ node: copyOf(state), key, value: child.proxy });
	return child.proxy;
}

/** Validates and stores an assignment of `value` at `key`. */
function assign({
	state,
	key,
	value,
}: {
	readonly state: DraftState;
	readonly key: string | symbol;
	readonly value: unknown;
}): true {
	const path = pathAt({ state, key });
	if (typeof key === "symbol") {
		return notPlainData({ path, found: "a symbol key" });
	}
	if (isArray(state.base)) {
		if (key === "length") {
			if (typeof value !== "number" || !isInteger(value) || value < 0) {
				return notPlainData({ path, found: "an invalid array length" });
			}
			if (value > MAX_LENGTH) {
				return notPlainData({ path, found: "an invalid array length" });
			}
			put({ node: copyOf(state), key, value });
			markModified(state);
			return true;
		}
		if (!isIndex(key)) {
			return notPlainData({ path, found: "a non-index key on an array" });
		}
	}
	const entered = entering({ state, key, value, path });
	put({ node: copyOf(state), key, value: entered });
	markModified(state);
	return true;
}

/**
 * What a value assigned at `key` is stored as: a draft of this update as
 * it is, a container rebuilt from the draft it replaces as a draft
 * continuing that one, and anything else a clone.
 */
function entering({
	state,
	key,
	value,
	path,
}: {
	readonly state: DraftState;
	readonly key: string;
	readonly value: unknown;
	readonly path: string;
}): unknown {
	if (!isNode(value)) return cloneData({ value, path });
	const { session } = state;
	if (session.drafts.has(value)) return value;
	const record = session.views.get(value);
	if (record !== undefined) return cloneData({ value: record.current, path });
	const replaced = replacedAt({ state, key });
	if (replaced !== undefined && isArray(replaced.base) === isArray(value)) {
		const level = plainLevel({ value, path });
		const rebuilt = level.entries.some((entry) => {
			return draftAt({ session, value: entry.value })?.parent === replaced;
		});
		if (rebuilt) return continuing({ state, replaced, level, path });
	}
	return cloneData({ value, path });
}

/**
 * The draft an assignment at `key` replaces, as first drafted from its
 * base: through a rebuilt container to the draft it continues.
 */
function replacedAt({
	state,
	key,
}: {
	readonly state: DraftState;
	readonly key: string;
}): DraftState | undefined {
	const source = sourceOf(state);
	if (!hasOwn(source, key)) return undefined;
	const value: unknown = reflectGet(source, key);
	if (!isNode(value)) return undefined;
	const replaced = state.session.drafts.get(value);
	return replaced?.continues ?? replaced;
}

/**
 * A rebuilt container's draft: the replaced draft's base, with a copy
 * holding the container's entries, this update's drafts as they are and
 * anything else cloned, modified from the start.
 */
function continuing({
	state,
	replaced,
	level,
	path,
}: {
	readonly state: DraftState;
	readonly replaced: DraftState;
	readonly level: PlainLevel;
	readonly path: string;
}): object {
	const { session } = state;
	const draft = draftOf({
		session,
		base: replaced.base,
		parent: state,
		path,
		continues: replaced,
	});
	const copy = emptyLike(replaced.base);
	for (const entry of level.entries) {
		const kept = draftAt({ session, value: entry.value }) !== undefined;
		const value = kept ? entry.value : cloneData(entry);
		put({ node: copy, key: entry.key, value });
	}
	if (level.length !== undefined) {
		put({ node: copy, key: "length", value: level.length });
	}
	draft.copy = copy;
	draft.modified = true;
	return draft.proxy;
}

/** The draft of this update a value is, if it is one. */
function draftAt({
	session,
	value,
}: {
	readonly session: Session;
	readonly value: unknown;
}): DraftState | undefined {
	if (!isNode(value)) return undefined;
	return session.drafts.get(value);
}

/** The traps of one draft, reading its state through `stateOf`. */
function draftHandler(stateOf: () => DraftState): ProxyHandler<object> {
	/** The draft's state, or a panic once its recipe returned. */
	const live = (): DraftState => {
		const state = stateOf();
		if (!state.session.live) return draftEscaped();
		return state;
	};
	return freeze({
		get: (_shell: object, key: string | symbol, receiver: unknown): unknown => {
			const state = live();
			const source = sourceOf(state);
			if (typeof key === "string" && hasOwn(source, key)) {
				return readOwn({ state, key });
			}
			const prototype: unknown = getPrototypeOf(source);
			if (!isNode(prototype)) return undefined;
			return reflectGet(prototype, key, receiver);
		},
		set: (_shell: object, key: string | symbol, value: unknown): boolean => {
			return assign({ state: live(), key, value });
		},
		defineProperty: (
			_shell: object,
			key: string | symbol,
			descriptor: PropertyDescriptor,
		): boolean => {
			const state = live();
			const path = pathAt({ state, key });
			if (hasOwn(descriptor, "get") || hasOwn(descriptor, "set")) {
				return notPlainData({ path, found: "an accessor" });
			}
			if (key === "length" && isArray(state.base)) {
				if (!hasOwn(descriptor, "value")) return true;
				return assign({ state, key, value: descriptor.value });
			}
			// A new property's missing attributes default to false, as defineProperty's do
			const existing = typeof key === "string" && hasOwn(sourceOf(state), key);
			for (const attribute of ["enumerable", "writable", "configurable"]) {
				const given: unknown = reflectGet(descriptor, attribute);
				if (given === false || (given === undefined && !existing)) {
					return notPlainData({
						path,
						found: `a property that isn't ${attribute}`,
					});
				}
			}
			if (!hasOwn(descriptor, "value")) return true;
			return assign({ state, key, value: descriptor.value });
		},
		deleteProperty: (_shell: object, key: string | symbol): boolean => {
			const state = live();
			if (typeof key === "symbol") return true;
			if (!hasOwn(sourceOf(state), key)) return true;
			// As an array's own: its length can't be deleted
			if (key === "length" && isArray(state.base)) return false;
			reflectDelete(copyOf(state), key);
			markModified(state);
			return true;
		},
		has: (_shell: object, key: string | symbol): boolean => {
			return reflectHas(sourceOf(live()), key);
		},
		ownKeys: (): (string | symbol)[] => ownKeys(sourceOf(live())),
		getOwnPropertyDescriptor: (
			_shell: object,
			key: string | symbol,
		): PropertyDescriptor | undefined => {
			const state = live();
			const source = sourceOf(state);
			if (typeof key === "symbol" || !hasOwn(source, key)) return undefined;
			if (key === "length" && isArray(source)) {
				return {
					value: source.length,
					writable: true,
					enumerable: false,
					configurable: false,
				};
			}
			return {
				value: readOwn({ state, key }),
				writable: true,
				enumerable: true,
				configurable: true,
			};
		},
		setPrototypeOf: (): never => {
			const state = live();
			return notPlainData({ path: state.path, found: "a prototype change" });
		},
		preventExtensions: (): never => {
			const state = live();
			return notPlainData({
				path: state.path,
				found: "a non-extensible draft",
			});
		},
	});
}
