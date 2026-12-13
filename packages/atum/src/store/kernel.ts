/**
 * Internal: builds a store's kernel and pair, behind `store`. Not in the
 * export map: the kernel is the store's intrinsics (access tiers).
 *
 * @module
 */

import {
	asyncRecipe,
	nestedUpdate,
	notPlainData,
	writeInMemo,
} from "../issues.ts";
import type { RealmState } from "../realm.ts";
import { metaOf } from "../signal.ts";
import { join } from "../transaction.ts";
import { apply, prepare } from "./commit.ts";
import { draftOf, session } from "./draft.ts";
import { cloneData, isNode, ROOT_PATH } from "./plain.ts";
import { viewOf } from "./reader.ts";
import { type StoreKernel, storeCell } from "./record.ts";
import type {
	Draft,
	StorePair,
	StoreReader,
	StoreView,
	StoreWriter,
} from "./store.ts";

const { freeze } = Object;
const { apply: reflectApply, get: reflectGet } = Reflect;
const promiseThen = Promise.prototype.then;

/**
 * Internal: builds a store, returning its kernel with its pair, so a unit
 * test can see its records and cells.
 *
 * @template T The type of the value
 * @param options The realm's state, the first value, and the label
 * @returns The pair, and the kernel behind it
 */
export function storeKernel<T extends object>({
	state,
	initial,
	label,
}: {
	readonly state: RealmState;
	readonly initial: T;
	readonly label: string | undefined;
}): { readonly pair: StorePair<T>; readonly kernel: StoreKernel } {
	const node = cloneData({ value: initial, path: ROOT_PATH });
	if (!isNode(node)) {
		return notPlainData({ path: ROOT_PATH, found: "a primitive" });
	}
	const kernel: StoreKernel = {
		state,
		label,
		records: new WeakMap(),
		views: new WeakMap(),
		root: {
			current: node,
			cells: new Map(),
			keys: undefined,
			view: undefined,
			path: ROOT_PATH,
		},
		commit: storeCell({ state, label }),
		updating: false,
	};
	kernel.records.set(node, kernel.root);
	const reader: StoreReader<T> = freeze({
		get: (): StoreView<T> => {
			return described<StoreView<T>>(viewOf({ kernel, record: kernel.root }));
		},
		peek: (): StoreView<T> => described<StoreView<T>>(kernel.root.current),
		meta: metaOf(kernel.commit),
	});
	const writer: StoreWriter<T> = freeze({
		update: (recipe: (draft: Draft<T>) => void): void => {
			update({
				kernel,
				recipe: (draft): unknown => recipe(described<Draft<T>>(draft)),
			});
		},
	});
	return { pair: freeze({ reader, writer }), kernel };
}

/** Runs one update: the recipe over a live session, then the commit. */
function update({
	kernel,
	recipe,
}: {
	readonly kernel: StoreKernel;
	readonly recipe: (draft: object) => unknown;
}): void {
	const { state } = kernel;
	if (state.frame.inMemo) writeInMemo();
	if (kernel.updating) nestedUpdate();
	// Joins the realm first (P17); during a rollback this panics
	const tx = join(state);
	const live = session(kernel.views);
	const root = draftOf({
		session: live,
		base: kernel.root.current,
		parent: undefined,
		path: ROOT_PATH,
	});
	kernel.updating = true;
	let returned: unknown;
	try {
		returned = recipe(root.proxy);
	} finally {
		live.live = false;
		kernel.updating = false;
	}
	if (isThenable(returned)) {
		quiet(returned);
		asyncRecipe();
	}
	const prepared = prepare({ kernel, root, lineage: tx !== undefined });
	if (prepared !== undefined) apply({ kernel, prepared });
}

/** Whether a recipe's return has a callable `then`; a throwing getter is no. */
function isThenable(value: unknown): value is object {
	if (
		(typeof value !== "object" || value === null) &&
		typeof value !== "function"
	) {
		return false;
	}
	try {
		return typeof reflectGet(value, "then") === "function";
	} catch {
		return false;
	}
}

/**
 * Handles a refused promise's rejection, so its dead draft's panic isn't
 * reported unhandled. The captured `then` brand-checks: a thenable that
 * isn't a native promise is left alone, and none of its methods is called.
 */
function quiet(thenable: object): void {
	try {
		reflectApply(promiseThen, thenable, [undefined, ignore]);
	} catch {
		// Not a native promise: no rejection to track
	}
}

/** Drops a refused promise's settlement. */
function ignore(): void {}

/**
 * Hands out a store's node or view at the static type it describes: the
 * one place a store asserts a type. A node is cloned, and a view proxied,
 * from a value of type `T` at runtime, which TypeScript can't follow, so
 * the overload states what the implementation can't prove.
 */
function described<T>(value: object): T;
function described(value: object): unknown {
	return value;
}
