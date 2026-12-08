/**
 * The {@linkcode LatchSlot} class and the {@linkcode latchSlot} constructor.
 *
 * @module
 */

import { Struct } from "@sekhmet/primordials/struct";
import type { Latch } from "@/src/latch/mini/core.ts";

/**
 * What a {@linkcode LatchSlot} holds: its current latch, which each switch
 * replaces.
 *
 * @template A The type of the active value
 * @template I The type of the inactive value
 */
export interface LatchSlotParams<A, I> {
	/** The latch held now. A switch replaces it and never changes it. */
	state: Latch<A, I>;
	/**
	 * Never called. It takes `A` and `I` as inputs, so a slot stays invariant
	 * where `in out` isn't checked: between a subclass and its base, and
	 * through a `Struct` of its params.
	 */
	readonly accepts: (active: A, inactive: I) => void;
}

/** Every slot's `accepts`: shared, so two slots can compare as equal. */
function accepts(): void {}

/**
 * A place that holds a `Latch` and switches it between its two states: the
 * mutable counterpart of the immutable `Latch`. `state` hands out the latch it
 * holds now as a snapshot, which a later switch never changes.
 *
 * A common pattern is a private `LatchSlot` in another class, which controls
 * who may switch it.
 *
 * A slot is invariant in `A` and `I`: a `LatchSlot<number, string>` is not a
 * `LatchSlot<number, unknown>`, since the wider view could deactivate it with a
 * number. Its `isActive` and `isInactive` are booleans rather than type guards,
 * since a narrowing of something that changes would go stale. To narrow, test
 * the snapshot.
 *
 * A type written by hand can still get past that invariance:
 *
 * - **A method view.** TypeScript checks a method's parameters bivariantly
 *   everywhere, so `{ deactivate(value: unknown): unknown }` accepts a main
 *   `LatchSlot<number, string>` (from `@sekhmet/enum/latch-slot`), and
 *   deactivating through it writes a value that isn't a string. A `Struct`
 *   whose params declare `accepts` as a method widens either form the same
 *   way.
 * - **The params.** `getStructParams` reaches them, and a wider type for
 *   their `state` alone can assign the wrong latch to it.
 *
 * Don't view a slot through such a type, or write to its params.
 *
 * @template A The type of the active value
 * @template I The type of the inactive value
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Active, unwrap, unwrapInactive } from "@sekhmet/enum/latch/mini";
 * import { deactivate, latchSlot, state } from "@sekhmet/enum/latch-slot/mini";
 *
 * const slot = latchSlot<number, string>(Active(42));
 * const before = state(slot);
 * deactivate(slot, "paused");
 *
 * assertEquals(unwrapInactive(state(slot)), "paused");
 * assertEquals(unwrap(before), 42);
 * ```
 */
export class LatchSlot<in out A, in out I> extends Struct<
	LatchSlotParams<A, I>
> {}

/**
 * Creates a slot that starts out holding `initial`. The slot never changes
 * that latch: a switch makes the slot hold another one, so one latch may start
 * any number of slots.
 *
 * @template A The type of the active value
 * @template I The type of the inactive value
 * @param initial The latch the slot starts out holding
 * @returns A new slot
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Active, type Latch, unwrap, unwrapInactive } from "@sekhmet/enum/latch/mini";
 * import { deactivate, latchSlot, state } from "@sekhmet/enum/latch-slot/mini";
 *
 * const on: Latch<number, string> = Active(42);
 * const first = latchSlot(on);
 * const second = latchSlot(on);
 * deactivate(first, "paused");
 *
 * assertEquals(unwrapInactive(state(first)), "paused");
 * assertEquals(unwrap(state(second)), 42);
 * ```
 */
export function latchSlot<A, I>(initial: Latch<A, I>): LatchSlot<A, I> {
	return new LatchSlot<A, I>({ state: initial, accepts });
}
