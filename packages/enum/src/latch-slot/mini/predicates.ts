/**
 * Testing a latch slot: `isActive` and `isInactive`.
 *
 * @module
 */

import * as latch from "@/src/latch/mini/predicates.ts";
import { state } from "./accessors.ts";
import type { LatchSlot } from "./core.ts";

/**
 * Whether the slot is active now.
 *
 * Returns a boolean rather than narrowing: the slot changes in place, so a
 * narrowing of it could go stale. To narrow, test the snapshot `state` returns,
 * with `@sekhmet/enum/latch`'s `isActive`.
 *
 * @template A The type of the active value
 * @template I The type of the inactive value
 * @param self The slot to test
 * @returns Whether it holds an `Active` latch
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Active } from "@sekhmet/enum/latch/mini";
 * import { deactivate, isActive, latchSlot } from "@sekhmet/enum/latch-slot/mini";
 *
 * const slot = latchSlot<number, string>(Active(42));
 * assertEquals(isActive(slot), true);
 *
 * deactivate(slot, "paused");
 * assertEquals(isActive(slot), false);
 * ```
 */
export function isActive<A, I>(self: LatchSlot<A, I>): boolean {
	return latch.isActive(state(self));
}

/**
 * Whether the slot is inactive now.
 *
 * Returns a boolean rather than narrowing: the slot changes in place, so a
 * narrowing of it could go stale. To narrow, test the snapshot `state` returns,
 * with `@sekhmet/enum/latch`'s `isInactive`.
 *
 * @template A The type of the active value
 * @template I The type of the inactive value
 * @param self The slot to test
 * @returns Whether it holds an `Inactive` latch
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Inactive } from "@sekhmet/enum/latch/mini";
 * import { activate, isInactive, latchSlot } from "@sekhmet/enum/latch-slot/mini";
 *
 * const slot = latchSlot<number, string>(Inactive("paused"));
 * assertEquals(isInactive(slot), true);
 *
 * activate(slot, 42);
 * assertEquals(isInactive(slot), false);
 * ```
 */
export function isInactive<A, I>(self: LatchSlot<A, I>): boolean {
	return latch.isInactive(state(self));
}
