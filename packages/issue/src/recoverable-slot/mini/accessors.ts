/**
 * Reading a recoverable slot: `state`.
 *
 * @module
 */

import { getStructParams } from "@sekhmet/primordials/struct";
import type { Recoverable } from "@/src/recoverable/mini/core.ts";
import type { RecoverableSlot } from "./core.ts";

/**
 * The state the slot holds now, an immutable snapshot: handling gives the slot
 * another state and leaves this one as it was, so narrowing it can't go stale.
 *
 * @template T The value there is to repair
 * @template R The residue repairing it yields
 * @param self The slot to read
 * @returns The state it holds now
 */
export function state<T, R>(self: RecoverableSlot<T, R>): Recoverable<T, R> {
	return getStructParams(self).state;
}
