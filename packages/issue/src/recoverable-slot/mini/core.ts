/**
 * The {@linkcode RecoverableSlot} class and the {@linkcode recoverableSlot}
 * constructor.
 *
 * @module
 */

import { Struct } from "@sekhmet/primordials/struct";
import type { Recoverable } from "@/src/recoverable/mini/core.ts";

/**
 * What a {@linkcode RecoverableSlot} holds: its current state, which handling
 * replaces, once.
 *
 * @template T The value there is to repair
 * @template R The residue repairing it yields
 */
export interface RecoverableSlotParams<T, R> {
	/** The state held now. Handling replaces it and never changes it. */
	state: Recoverable<T, R>;
	/**
	 * Never called. It takes `T` and `R` as inputs, so a slot stays invariant
	 * where `in out` isn't checked: between a subclass and its base, and
	 * through a `Struct` of its params (#246).
	 */
	readonly accepts: (value: T, residue: R) => void;
}

/** Every slot's `accepts`: shared, so two slots can compare as equal. */
function accepts(): void {}

/**
 * A place that holds a `Recoverable` and moves it on, once, from `Unhandled`
 * to `Handled`: see `attempt` and `handle`. Everyone holding the slot sees the
 * move. `state` hands out the state it holds now as a snapshot.
 *
 * The slot knows nothing about what it repairs: `T` may be an issue, an
 * issue's facts, or any other value.
 *
 * It is invariant in `T` and `R`, and its predicates are booleans, as enum's
 * `OptionSlot` is. A structural type written by hand, with a wider method
 * parameter, still accepts a main slot (#98): don't view one through it.
 *
 * @template T The value there is to repair
 * @template R The residue repairing it yields
 */
export class RecoverableSlot<in out T, in out R> extends Struct<
	RecoverableSlotParams<T, R>
> {}

/**
 * Creates a slot that starts out holding `initial`.
 *
 * @template T The value there is to repair
 * @template R The residue repairing it yields
 * @param initial The state the slot starts out holding
 * @returns A new slot
 */
export function recoverableSlot<T, R>(
	initial: Recoverable<T, R>,
): RecoverableSlot<T, R> {
	return new RecoverableSlot<T, R>({ state: initial, accepts });
}
