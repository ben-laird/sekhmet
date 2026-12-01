/**
 * Testing a recoverable slot: `isUnhandled` and `isHandled`.
 *
 * @module
 */

import * as recoverable from "@/src/recoverable/mini/predicates.ts";
import { state } from "./accessors.ts";
import type { RecoverableSlot } from "./core.ts";

/**
 * Whether the slot is unhandled now: a boolean, since the slot changes. To
 * narrow, test the snapshot `state` returns.
 *
 * @template T The value there is to repair
 * @template R The residue repairing it yields
 * @param self The slot to test
 * @returns Whether it is unhandled
 */
export function isUnhandled<T, R>(self: RecoverableSlot<T, R>): boolean {
	return recoverable.isUnhandled(state(self));
}

/**
 * Whether the slot is handled now: a boolean, since the slot changes. To
 * narrow, test the snapshot `state` returns.
 *
 * @template T The value there is to repair
 * @template R The residue repairing it yields
 * @param self The slot to test
 * @returns Whether it is handled
 */
export function isHandled<T, R>(self: RecoverableSlot<T, R>): boolean {
	return recoverable.isHandled(state(self));
}
