/**
 * Reading an option slot: `state`.
 *
 * @module
 */

import { getStructParams } from "@sekhmet/primordials/struct";
import type { Option } from "@/src/option/mini/core.ts";
import type { OptionSlot } from "./core.ts";

/**
 * The option the slot holds now. It is an immutable snapshot: writing to the
 * slot later makes the slot hold another option, and this one stays as it was,
 * so narrowing it can't go stale.
 *
 * Here two reads with no write between give the same option. The main `state()`
 * may wrap it anew on each read, so compare snapshots by content.
 *
 * @template T The type of the value the slot may hold
 * @param self The slot to read
 * @returns The option it holds now
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { union } from "@sekhmet/enum/core/mini";
 * import * as option from "@sekhmet/enum/option/mini";
 * import { optionSlot, state, take } from "@sekhmet/enum/option-slot/mini";
 *
 * const slot = optionSlot(option.Some("ada"));
 * const held = state(slot);
 *
 * if (option.isSome(held)) {
 * 	take(slot); // empties the slot, not the snapshot
 * 	const name: string = union(held);
 * 	assertEquals(name, "ada");
 * }
 * ```
 */
export function state<T>(self: OptionSlot<T>): Option<T> {
	return getStructParams(self).state;
}
