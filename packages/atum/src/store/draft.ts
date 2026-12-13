/**
 * Internal: an update's drafts. A draft is a Proxy over one node of the
 * tree that the recipe mutates as if it were the node: its first write
 * copies the node shallowly (its ancestors already copied, to hold it),
 * and marks it and its ancestors modified. Reading a child node drafts it
 * in place, so the same draft comes back on every read, and a draft moved
 * within its container is the same draft at its new index.
 *
 * An assigned value that isn't one of this update's drafts is validated
 * and cloned on entry (`plain.ts`). Every draft of an update shares one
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
	/** Whether a commit placed it, keeping its lineage, already. */
	kept: boolean;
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
 * @param options The session, the node, the draft that holds it, and its
 *   path
 * @returns The draft
 */
export function draftOf({
	session,
	base,
	parent,
	path,
}: {
	readonly session: Session;
	readonly base: object;
	readonly parent: DraftState | undefined;
	readonly path: string;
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
		kept: false,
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
	put({ node: copyOf(state), key, value: entering({ state, value, path }) });
	markModified(state);
	return true;
}

/** What an assigned value is stored as: a draft of this update, or a clone. */
function entering({
	state,
	value,
	path,
}: {
	readonly state: DraftState;
	readonly value: unknown;
	readonly path: string;
}): unknown {
	if (!isNode(value)) return cloneData({ value, path });
	if (state.session.drafts.has(value)) return value;
	const record = state.session.views.get(value);
	if (record !== undefined) return cloneData({ value: record.current, path });
	return cloneData({ value, path });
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
