/**
 * `@sekhmet/atum`: fine-grained reactivity, SolidJS-style, built from a
 * graph of `@sekhmet/nun` nodes.
 *
 * - **Cells.** A `signal` holds a value you write; a `memo` derives one
 *   from what it reads, lazily, and caches it. Both read with `get()`
 *   (tracked) or `peek()` (untracked).
 * - **Push marks, pull values.** A write sends a `void` mark down nun's
 *   edges; values stay in the cells. A read pulls: it asks its sources, in
 *   order, whether they changed, and recomputes only if one did.
 * - **The realm.** Every cell belongs to a `realm`, which knows who is
 *   reading now, so `a.get()` tracks with no module-level state.
 *
 * Import `EffectEnd`'s `Disposed` and `Panicked` constructors from
 * `@sekhmet/atum/effect-end`.
 *
 * @example
 * ```ts
 * import { memo, realm, signal } from "@sekhmet/atum";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { assertEquals } from "@std/assert";
 *
 * const world = realm({ panics: definePanicRuntime() });
 * const s = signal({ realm: world, initial: 1 });
 * const a = memo({ realm: world, compute: () => s.get() * 10 });
 * const b = memo({ realm: world, compute: () => s.get() * 100 });
 * const pair = memo({ realm: world, compute: () => `${a.get()},${b.get()}` });
 *
 * assertEquals(pair.get(), "10,100");
 * s.set(2);
 * assertEquals(pair.get(), "20,200"); // never "20,100"
 * ```
 *
 * @module
 */

export {
	EffectEnd,
	type EffectEndVariants,
} from "./src/effect-end/main/mod.ts";
export { type MemoOptions, memo } from "./src/memo.ts";
export { Realm, type RealmOptions, realm } from "./src/realm.ts";
export { untrack } from "./src/scope.ts";
export {
	type Equals,
	type ReadonlySignal,
	type Signal,
	type SignalOptions,
	signal,
} from "./src/signal.ts";
