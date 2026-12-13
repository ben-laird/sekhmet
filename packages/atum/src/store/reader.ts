/**
 * Internal: a store's read-only views. A view is a Proxy over one record,
 * the same object for the record's whole life, and each property read
 * through it inside a computation tracks just that (node, key).
 *
 * Its target is a mutable empty shell (`{}` or `[]`), never the frozen
 * node: Proxy invariants forbid a frozen target's properties from
 * reading as anything but their own values, and a view hands out child
 * views. An array's shell keeps `Array.isArray` true, and its one
 * non-configurable property, `length`, is reported as the shell has it.
 * Every write panics with `atum/ReaderWrite`, rather than returning
 * `false`, which would throw an uncoded `TypeError`.
 *
 * @module
 */

import { readerWrite } from "../issues.ts";
import { childPath, emptyLike, isNode } from "./plain.ts";
import {
	recordOf,
	type StoreKernel,
	type StoreRecord,
	trackKey,
	trackKeys,
	trackPresence,
} from "./record.ts";

const { freeze, hasOwn } = Object;
const { isArray } = Array;
const { get: reflectGet, has: reflectHas, ownKeys } = Reflect;
const ProxyConstructor = Proxy;

/**
 * A record's view, made on first ask.
 *
 * @param options The kernel, and the record
 * @returns Its read-only view
 */
export function viewOf({
	kernel,
	record,
}: {
	readonly kernel: StoreKernel;
	readonly record: StoreRecord;
}): object {
	if (record.view !== undefined) return record.view;
	const view = new ProxyConstructor(
		emptyLike(record.current),
		viewHandler({ kernel, record }),
	);
	record.view = view;
	kernel.views.set(view, record);
	return view;
}

/** The traps of one record's view. */
function viewHandler({
	kernel,
	record,
}: {
	readonly kernel: StoreKernel;
	readonly record: StoreRecord;
}): ProxyHandler<object> {
	/** What an own key of the node reads as: a leaf, or a child's view. */
	const child = (key: string): unknown => {
		const node = record.current;
		const value: unknown = reflectGet(node, key);
		if (!isNode(value)) return value;
		const pathOf = (): string => {
			return childPath({ path: record.path, key, inArray: isArray(node) });
		};
		return viewOf({
			kernel,
			record: recordOf({ kernel, node: value, pathOf }),
		});
	};
	/** Panics for a write aimed at `key`, or at the node itself. */
	const refuse = (key?: string | symbol): never => {
		if (key === undefined) return readerWrite({ path: record.path });
		const path = childPath({
			path: record.path,
			key,
			inArray: isArray(record.current),
		});
		return readerWrite({ path });
	};
	return freeze({
		get: (_shell: object, key: string | symbol): unknown => {
			const node = record.current;
			if (typeof key === "symbol") return reflectGet(node, key);
			if (hasOwn(node, key)) {
				trackKey({ kernel, record, key });
				return child(key);
			}
			// An array's prototype keys (map, at) can't become own: its keys are indices
			if (isArray(node) && reflectHas(node, key)) return reflectGet(node, key);
			// An object may gain any key, constructor and toString included
			trackKey({ kernel, record, key });
			return reflectGet(node, key);
		},
		has: (_shell: object, key: string | symbol): boolean => {
			const node = record.current;
			if (typeof key === "symbol") return reflectHas(node, key);
			if (isArray(node) && !hasOwn(node, key) && reflectHas(node, key)) {
				return true;
			}
			// Presence only: a change of the key's value doesn't change the answer
			trackPresence({ kernel, record, key });
			return reflectHas(node, key);
		},
		ownKeys: (): (string | symbol)[] => {
			trackKeys({ kernel, record });
			return ownKeys(record.current);
		},
		getOwnPropertyDescriptor: (
			_shell: object,
			key: string | symbol,
		): PropertyDescriptor | undefined => {
			const node = record.current;
			if (typeof key === "symbol") return undefined;
			// Listing keys (Object.keys, for…in) asks this per key: track the keys only
			trackKeys({ kernel, record });
			if (key === "length" && isArray(node)) {
				// As the shell has it: non-configurable, so reported so
				return {
					value: node.length,
					writable: true,
					enumerable: false,
					configurable: false,
				};
			}
			if (!hasOwn(node, key)) return undefined;
			// The snapshot's own value, untracked: no child record or view is made
			return {
				value: reflectGet(node, key),
				writable: false,
				enumerable: true,
				configurable: true,
			};
		},
		set: (_shell: object, key: string | symbol): never => refuse(key),
		defineProperty: (_shell: object, key: string | symbol): never => {
			return refuse(key);
		},
		deleteProperty: (_shell: object, key: string | symbol): never => {
			return refuse(key);
		},
		setPrototypeOf: (): never => refuse(),
		preventExtensions: (): never => refuse(),
	});
}
