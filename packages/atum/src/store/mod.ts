/**
 * `@sekhmet/atum/store`: a tree of plain data read field by field. A
 * store's reader hands out a read-only view whose every property read,
 * inside a computation, tracks just that field, and a frozen snapshot;
 * its writer changes the tree through a copy-on-write draft, as one
 * write.
 *
 * @example
 * ```ts
 * import { memo, realm } from "@sekhmet/atum";
 * import { store } from "@sekhmet/atum/store";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { assertEquals } from "@std/assert";
 *
 * const world = realm({ panics: definePanicRuntime() });
 * const cart = store({
 * 	realm: world,
 * 	initial: { items: [{ name: "book", qty: 1, cents: 2000 }] },
 * });
 * const total = memo({
 * 	realm: world,
 * 	compute: () => {
 * 		return cart.reader.get().items.reduce((sum, i) => sum + i.qty * i.cents, 0);
 * 	},
 * });
 *
 * cart.writer.update((draft) => {
 * 	draft.items.push({ name: "pen", qty: 2, cents: 150 });
 * });
 * assertEquals(total.get(), 2300);
 * ```
 *
 * @module
 */

export {
	type Draft,
	type StoreOptions,
	type StorePair,
	type StoreReader,
	type StoreView,
	type StoreWriter,
	store,
} from "./store.ts";
