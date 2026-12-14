/**
 * `store`: a tree of plain data read field by field. A computation that
 * reads `shop.cart.items[2].qty` through the store's view reruns when that
 * field changes, and not when anything else in the tree does.
 *
 * @module
 */

import { type Realm, stateOf } from "../realm.ts";
import type { SignalReader } from "../signal.ts";
import { storeKernel } from "./kernel.ts";

/**
 * The read-only view of a value in a store: every object and array in it
 * read-only, all the way down. What `reader.get()` and `reader.peek()`
 * return.
 *
 * @template T The type of the value
 */
export type StoreView<T> = T extends
	| string
	| number
	| boolean
	| bigint
	| null
	| undefined
	? T
	: { readonly [K in keyof T]: StoreView<T[K]> };
// {}

/**
 * The mutable draft of a value in a store, as an update's recipe sees it:
 * every object and array in it writable, all the way down.
 *
 * @template T The type of the value
 */
export type Draft<T> = T extends
	| string
	| number
	| boolean
	| bigint
	| null
	| undefined
	? T
	: { -readonly [K in keyof T]: Draft<T[K]> };
// {}

/**
 * The read-only half of a store, and a {@linkcode SignalReader} of its
 * view, so it passes wherever a signal reader is wanted.
 *
 * - `get()` returns the read-only **view**, a Proxy: each property read
 *   through it inside a memo's compute or an effect's run tracks just that
 *   field. `get()` itself tracks nothing. The view of a node is the same
 *   object on every read, across edits and moves within its list, but it
 *   is never `===` its node in the snapshot.
 * - `peek()` returns the frozen **snapshot**, untracked: plain data,
 *   shared with every later snapshot where nothing changed, and safe to
 *   hand out.
 * - `meta.node()` is the store's commit channel in nun's event graph,
 *   labeled with the store's label (S9).
 *
 * Covariant, as a signal reader is.
 *
 * @template T The type of the store's value
 */
export interface StoreReader<out T> extends SignalReader<StoreView<T>> {}

/**
 * The write half of a store. Invariant, not contravariant like a
 * `SignalWriter`: a draft is read as well as written (S3).
 *
 * `set` and `reconcile` come in a later phase.
 *
 * @template T The type of the store's value
 */
export interface StoreWriter<in out T> {
	/**
	 * Changes the store through a mutable draft of it. The recipe mutates
	 * the draft as if it were the value (assign, `delete`, `push`,
	 * `splice`, …); copy-on-write keeps the snapshot it began from intact.
	 * Its return value is ignored.
	 *
	 * Once the recipe returns, the update commits as one write: the nodes
	 * it wrote are copied and frozen, every computation that read a field
	 * whose value changed is marked, and the effects that depend on them
	 * run once (inside a transaction, once the outermost commits; a
	 * rollback puts the store back exactly). A recipe that throws commits
	 * nothing. A value assigned into the draft is validated and cloned; a
	 * draft moved within its own array or object, or into one rebuilt from
	 * it (`draft.items = draft.items.filter(…)`), keeps its identity, as
	 * does the rebuilt one, and one placed anywhere else is copied.
	 *
	 * @param recipe Mutates the draft; it must be synchronous
	 * @throws {Panic} `atum/WriteInMemo` inside a memo's compute,
	 *   `atum/NestedUpdate` from inside an update of the same store,
	 *   `atum/NotPlainData` for a value that isn't plain data, a hole in an
	 *   array or a cycle, `atum/DraftEscaped` when the draft is used after
	 *   the recipe returned, `atum/AsyncRecipe` when the recipe returns a
	 *   thenable (nothing commits), and `seshat/WriteDuringRollback` during
	 *   a rollback
	 */
	update(recipe: (draft: Draft<T>) => void): void;
}

/**
 * What `store` hands out: its two halves, each given to whoever needs it.
 *
 * @template T The type of the store's value
 */
export interface StorePair<T> {
	/** The read-only half. */
	readonly reader: StoreReader<T>;
	/** The write half. */
	readonly writer: StoreWriter<T>;
}

/**
 * What a store is made of.
 *
 * @template T The type of its value
 */
export interface StoreOptions<T extends object> {
	/** The realm it belongs to. */
	readonly realm: Realm;
	/**
	 * Its first value: plain data (primitives, plain objects and dense
	 * arrays), validated and cloned, so the store shares nothing with it.
	 */
	readonly initial: T;
	/**
	 * What its commit channel is called in nun's event graph; each field's
	 * cell is labeled with it and the path it was first read through
	 * (`shop.cart.items[2].qty`). None by default.
	 */
	readonly label?: string | undefined;
}

/**
 * Makes a store: a tree of plain data, handed out as a reader and a
 * writer. A computation reading a field through the reader's view reruns
 * only when that field changes. The pair, its reader and writer are
 * frozen.
 *
 * @template T The type of the value
 * @param options The realm, the first value, and an optional label
 * @returns The store's reader and writer
 * @throws {Panic} `atum/NotPlainData` when `initial` isn't plain data
 *
 * @example
 * ```ts
 * import { effect, realm, root, store } from "@sekhmet/atum";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { assertEquals } from "@std/assert";
 *
 * const world = realm({ panics: definePanicRuntime() });
 * const shop = store({
 * 	realm: world,
 * 	initial: { user: { name: "Ada" }, items: [{ name: "book", qty: 1 }] },
 * });
 * const names: string[] = [];
 * root({
 * 	realm: world,
 * 	run: () => {
 * 		effect({ realm: world, run: () => void names.push(shop.reader.get().user.name) });
 * 	},
 * });
 *
 * shop.writer.update((draft) => {
 * 	const book = draft.items[0];
 * 	if (book !== undefined) book.qty += 1;
 * });
 * shop.writer.update((draft) => {
 * 	draft.user.name = "Grace";
 * });
 *
 * assertEquals(names, ["Ada", "Grace"], "only the name's change reruns the effect");
 * assertEquals(shop.reader.peek().items[0]?.qty, 2);
 * ```
 */
export function store<T extends object>({
	realm,
	initial,
	label,
}: StoreOptions<T>): StorePair<T> {
	return storeKernel<T>({ state: stateOf(realm), initial, label }).pair;
}
