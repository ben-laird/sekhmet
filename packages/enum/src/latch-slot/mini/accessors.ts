/**
 * Reading a latch slot: `state`.
 *
 * @module
 */

import { getStructParams } from "@sekhmet/primordials/struct";
import type { Latch } from "@/src/latch/mini/core.ts";
import type { LatchSlot } from "./core.ts";

/**
 * The latch the slot holds now. It is an immutable snapshot: switching the
 * slot later makes the slot hold another latch, and this one stays as it was,
 * so narrowing it can't go stale.
 *
 * Here two reads with no write between give the same latch. The main `state()`
 * may wrap it anew on each read, so compare snapshots by content.
 *
 * @template A The type of the active value
 * @template I The type of the inactive value
 * @param self The slot to read
 * @returns The latch it holds now
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { union } from "@sekhmet/enum/core/mini";
 * import * as latch from "@sekhmet/enum/latch/mini";
 * import { deactivate, latchSlot, state } from "@sekhmet/enum/latch-slot/mini";
 *
 * const slot = latchSlot<number, string>(latch.Active(42));
 * const held = state(slot);
 *
 * if (latch.isActive(held)) {
 * 	deactivate(slot, "paused"); // switches the slot, not the snapshot
 * 	const value: number = union(held);
 * 	assertEquals(value, 42);
 * }
 * ```
 */
export function state<A, I>(self: LatchSlot<A, I>): Latch<A, I> {
	return getStructParams(self).state;
}
