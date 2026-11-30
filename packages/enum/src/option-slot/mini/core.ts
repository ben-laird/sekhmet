/**
 * The {@linkcode OptionSlot} class and the {@linkcode optionSlot} constructor.
 *
 * @module
 */

import { Struct } from "@sekhmet/primordials/struct";
import type { Option } from "@/src/option/mini/core.ts";

/**
 * What an {@linkcode OptionSlot} holds: its current option, which each write
 * replaces.
 *
 * @template T The type of the value the slot may hold
 */
export interface OptionSlotParams<T> {
	/** The option held now. A write replaces it and never changes it. */
	state: Option<T>;
	/**
	 * Never set. It takes `T` as an input, so a slot stays invariant where
	 * `in out` isn't checked: between a subclass and its base.
	 */
	readonly accepts?: (value: T) => void;
}

/**
 * A place that holds an `Option` and can change which one: the mutable
 * counterpart of the immutable `Option`, as Rust's `&mut Option<T>` or
 * `Cell<Option<T>>` is. `state` hands out the option it holds now as a
 * snapshot, which a later write never changes.
 *
 * A slot is invariant in `T`: an `OptionSlot<string>` is not an
 * `OptionSlot<unknown>`, since the wider view could insert a number. Its
 * `isSome` and `isNone` are booleans rather than type guards, since a
 * narrowing of something that changes would go stale. To narrow, test the
 * snapshot.
 *
 * The main `OptionSlot` (from `@sekhmet/enum/option-slot`) has a gap that
 * TypeScript accepts everywhere: a method's parameters are checked
 * bivariantly, so a structural type written by hand with a wider parameter,
 * such as `{ insert(value: unknown): unknown }`, accepts a main
 * `OptionSlot<string>`, and inserting through it writes a value that isn't a
 * string. Don't view a slot through such a type; the mini functions, which
 * take the `OptionSlot` class, have no such gap.
 *
 * @template T The type of the value the slot may hold
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { None, unwrap, unwrapOr } from "@sekhmet/enum/option/mini";
 * import { insert, optionSlot, state } from "@sekhmet/enum/option-slot/mini";
 *
 * const slot = optionSlot<number>(None());
 * const before = state(slot);
 * insert(slot, 42);
 *
 * assertEquals(unwrap(state(slot)), 42);
 * assertEquals(unwrapOr(before, 0), 0);
 * ```
 */
export class OptionSlot<in out T> extends Struct<OptionSlotParams<T>> {}

/**
 * Creates a slot that starts out holding `initial`. The slot never changes
 * that option: a write makes the slot hold another one, so one option may
 * start any number of slots.
 *
 * @template T The type of the value the slot may hold
 * @param initial The option the slot starts out holding
 * @returns A new slot
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { None, type Option, unwrap } from "@sekhmet/enum/option/mini";
 * import { insert, isNone, optionSlot, state } from "@sekhmet/enum/option-slot/mini";
 *
 * const empty: Option<number> = None();
 * const first = optionSlot(empty);
 * const second = optionSlot(empty);
 * insert(first, 42);
 *
 * assertEquals(unwrap(state(first)), 42);
 * assertEquals(isNone(second), true);
 * ```
 */
export function optionSlot<T>(initial: Option<T>): OptionSlot<T> {
	return new OptionSlot<T>({ state: initial });
}
