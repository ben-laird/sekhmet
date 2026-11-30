/**
 * Testing an option slot: `isSome` and `isNone`.
 *
 * @module
 */

import * as option from "@/src/option/mini/predicates.ts";
import { state } from "./accessors.ts";
import type { OptionSlot } from "./core.ts";

/**
 * Whether the slot holds a `Some` now.
 *
 * Returns a boolean rather than narrowing: the slot changes in place, so a
 * narrowing of it could go stale. To narrow, test the snapshot `state` returns,
 * with `@sekhmet/enum/option`'s `isSome`.
 *
 * @template T The type of the value the slot may hold
 * @param self The slot to test
 * @returns Whether it holds a `Some`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Some } from "@sekhmet/enum/option/mini";
 * import { isSome, optionSlot, take } from "@sekhmet/enum/option-slot/mini";
 *
 * const slot = optionSlot(Some(42));
 * assertEquals(isSome(slot), true);
 *
 * take(slot);
 * assertEquals(isSome(slot), false);
 * ```
 */
export function isSome<T>(self: OptionSlot<T>): boolean {
	return option.isSome(state(self));
}

/**
 * Whether the slot holds a `None` now.
 *
 * Returns a boolean rather than narrowing: the slot changes in place, so a
 * narrowing of it could go stale. To narrow, test the snapshot `state` returns,
 * with `@sekhmet/enum/option`'s `isNone`.
 *
 * @template T The type of the value the slot may hold
 * @param self The slot to test
 * @returns Whether it holds a `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { None } from "@sekhmet/enum/option/mini";
 * import { insert, isNone, optionSlot } from "@sekhmet/enum/option-slot/mini";
 *
 * const slot = optionSlot<number>(None());
 * assertEquals(isNone(slot), true);
 *
 * insert(slot, 42);
 * assertEquals(isNone(slot), false);
 * ```
 */
export function isNone<T>(self: OptionSlot<T>): boolean {
	return option.isNone(state(self));
}
