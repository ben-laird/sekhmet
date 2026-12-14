/**
 * `@sekhmet/atum`: fine-grained reactivity, SolidJS-style, built from a
 * graph of `@sekhmet/nun` nodes.
 *
 * - **Cells.** A `signal` holds a value you write, and hands out a
 *   `SignalReader` and a `SignalWriter` (`set`, `update`); a `memo` derives
 *   one from what it reads, lazily, caches it, and hands out a
 *   `SignalReader`; an `eagerMemo` is owned and kept warm, recomputed after
 *   each change with nothing reading it. A reader reads with `get()` (tracked) or `peek()`
 *   (untracked).
 * - **Effects.** An `effect` re-runs when something it read changed, once
 *   per change, never seeing half of one, and ends `Panicked` on its own if
 *   its body panics. Effects are owned: a `root`, or the run of the effect
 *   they were made in, which runs before them while it is queued in the
 *   same pass, or marked by an effect earlier in that pass.
 * - **Push marks, pull values.** A write sends a `void` mark down nun's
 *   edges; values stay in the cells. A read pulls: it asks its sources, in
 *   order, whether they changed, and recomputes only if one did.
 * - **The realm.** Every cell belongs to a `realm`, which knows who is
 *   reading now, so `a.get()` tracks with no module-level state, and
 *   decides when effects flush: synchronously when a write returns or the
 *   outermost transaction commits, or when its `scheduleFlush` says.
 * - **Transactions.** Writes join the realm's `@sekhmet/seshat` context
 *   (`realm({ transactions? })`): inside a `batch` or a `transact` they are
 *   tentative, and a rollback puts every signal and memo back, running no
 *   effect.
 *
 * The root exports classes, functions and types, but not `EffectEnd`'s
 * variant constructors: import `Disposed` and `Panicked` from
 * `@sekhmet/atum/effect-end` (`Panicked` is also an `Outcome`'s).
 *
 * @example
 * ```ts
 * import { effect, memo, realm, root, signal } from "@sekhmet/atum";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { assertEquals } from "@std/assert";
 *
 * const world = realm({ panics: definePanicRuntime() });
 * const pairs: string[] = [];
 * root({
 * 	realm: world,
 * 	run: () => {
 * 		const s = signal({ realm: world, initial: 1 });
 * 		const a = memo({ realm: world, compute: () => s.reader.get() * 10 });
 * 		const b = memo({ realm: world, compute: () => s.reader.get() * 100 });
 * 		effect({ realm: world, run: () => void pairs.push(`${a.get()},${b.get()}`) });
 * 		s.writer.set(2);
 * 	},
 * });
 * assertEquals(pairs, ["10,100", "20,200"]); // never "20,100"
 * ```
 *
 * @module
 */

export { eagerMemo } from "./src/eager-memo.ts";
export {
	type Effect,
	type EffectOptions,
	type EffectRun,
	effect,
} from "./src/effect.ts";
export {
	EffectEnd,
	type EffectEndVariants,
} from "./src/effect-end/main/mod.ts";
export { type MemoOptions, memo } from "./src/memo.ts";
export { Realm, type RealmOptions, realm } from "./src/realm.ts";
export { batch, type Root, root, untrack } from "./src/scope.ts";
export {
	type Equals,
	type SignalMeta,
	type SignalOptions,
	type SignalPair,
	type SignalReader,
	type SignalWriter,
	signal,
} from "./src/signal.ts";
export {
	type Draft,
	type StoreOptions,
	type StorePair,
	type StoreReader,
	type StoreView,
	type StoreWriter,
	store,
} from "./src/store/mod.ts";
