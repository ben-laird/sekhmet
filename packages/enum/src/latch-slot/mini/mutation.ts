/**
 * Switching a latch slot: the `activate*` and `deactivate*` functions. Each
 * makes the slot hold another latch and leaves the one it held unchanged.
 *
 * @module
 */

import { getStructParams } from "@sekhmet/primordials/struct";
import { match } from "@/src/core/mini/exit.ts";
import { Active, Inactive, type Latch } from "@/src/latch/mini/core.ts";
import type { Option } from "@/src/option/mini/core.ts";
import { state } from "./accessors.ts";
import type { LatchSlot } from "./core.ts";

/** Makes the slot hold `next`, and returns the latch it held. */
function swap<A, I>({
	slot,
	next,
}: {
	readonly slot: LatchSlot<A, I>;
	readonly next: Latch<A, I>;
}): Latch<A, I> {
	const params = getStructParams(slot);
	const previous = params.state;
	params.state = next;

	return previous;
}

/**
 * Switches an active slot to inactive. An inactive slot is left as it is.
 *
 * @template A The type of the active value
 * @template I The type of the inactive value
 * @param self The slot to deactivate
 * @param deactivatingValue The value for the inactive state
 * @returns The same slot, now inactive
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Active, unwrapInactive } from "@sekhmet/enum/latch/mini";
 * import { deactivate, latchSlot, state } from "@sekhmet/enum/latch-slot/mini";
 *
 * const slot = latchSlot<number, string>(Active(42));
 * deactivate(slot, "paused");
 *
 * assertEquals(unwrapInactive(state(slot)), "paused");
 * ```
 */
export function deactivate<A, I>(
	self: LatchSlot<A, I>,
	deactivatingValue: I,
): LatchSlot<A, I> {
	return deactivateWith(self, () => deactivatingValue);
}

/**
 * Switches an active slot to inactive, computing the inactive value from the
 * active one. An inactive slot is left as it is.
 *
 * @template A The type of the active value
 * @template I The type of the inactive value
 * @param self The slot to deactivate
 * @param deactivatingFn Computes the inactive value from the active one
 * @returns The same slot, now inactive
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Active, unwrapInactive } from "@sekhmet/enum/latch/mini";
 * import { deactivateWith, latchSlot, state } from "@sekhmet/enum/latch-slot/mini";
 *
 * const slot = latchSlot<number, string>(Active(42));
 * deactivateWith(slot, (n) => "was: " + n);
 *
 * assertEquals(unwrapInactive(state(slot)), "was: 42");
 * ```
 */
export function deactivateWith<A, I>(
	self: LatchSlot<A, I>,
	deactivatingFn: (activeValue: A) => I,
): LatchSlot<A, I> {
	return match(state(self))({
		Active(activeValue) {
			swap({ slot: self, next: Inactive(deactivatingFn(activeValue)) });

			return self;
		},
		Inactive: () => self,
	});
}

/**
 * Switches an active slot to inactive with the option's value, if it has one.
 *
 * @template A The type of the active value
 * @template I The type of the inactive value
 * @param self The slot to deactivate
 * @param option The value for the inactive state, if any
 * @returns The same slot
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Active, unwrap, unwrapInactive } from "@sekhmet/enum/latch/mini";
 * import { deactivateIf, latchSlot, state } from "@sekhmet/enum/latch-slot/mini";
 * import { None, Some } from "@sekhmet/enum/option/mini";
 *
 * const slot = latchSlot<number, string>(Active(42));
 * deactivateIf(slot, None()); // no change
 * assertEquals(unwrap(state(slot)), 42);
 *
 * deactivateIf(slot, Some("paused")); // deactivates
 * assertEquals(unwrapInactive(state(slot)), "paused");
 * ```
 */
export function deactivateIf<A, I>(
	self: LatchSlot<A, I>,
	option: Option<I>,
): LatchSlot<A, I> {
	return match(option)({
		Some: (deactivatingValue) => deactivate(self, deactivatingValue),
		None: () => self,
	});
}

/**
 * Asks the active value whether to switch an active slot to inactive, and with
 * what. An inactive slot is left as it is, and nothing is asked.
 *
 * @template A The type of the active value
 * @template I The type of the inactive value
 * @param self The slot to deactivate
 * @param option Takes the active value and returns the inactive one, if any
 * @returns The same slot
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Active, unwrapInactive } from "@sekhmet/enum/latch/mini";
 * import { deactivateWhen, latchSlot, state } from "@sekhmet/enum/latch-slot/mini";
 * import { None, Some } from "@sekhmet/enum/option/mini";
 *
 * const slot = latchSlot<number, string>(Active(42));
 * deactivateWhen(slot, (n) => (n > 40 ? Some("too high") : None()));
 *
 * assertEquals(unwrapInactive(state(slot)), "too high");
 * ```
 */
export function deactivateWhen<A, I>(
	self: LatchSlot<A, I>,
	option: (activeValue: A) => Option<I>,
): LatchSlot<A, I> {
	return match(state(self))({
		Active: (activeValue) => deactivateIf(self, option(activeValue)),
		Inactive: () => self,
	});
}

/**
 * Makes the slot inactive with the given value, whatever it was, and returns
 * the latch it held.
 *
 * @template A The type of the active value
 * @template I The type of the inactive value
 * @param self The slot to deactivate
 * @param deactivatingValue The value for the inactive state
 * @returns The latch the slot held
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Active, unwrap, unwrapInactive } from "@sekhmet/enum/latch/mini";
 * import { deactivateReplace, latchSlot, state } from "@sekhmet/enum/latch-slot/mini";
 *
 * const slot = latchSlot<number, string>(Active(42));
 * const previous = deactivateReplace(slot, "paused");
 *
 * assertEquals(unwrapInactive(state(slot)), "paused");
 * assertEquals(unwrap(previous), 42);
 * ```
 */
export function deactivateReplace<A, I>(
	self: LatchSlot<A, I>,
	deactivatingValue: I,
): Latch<A, I> {
	return swap({ slot: self, next: Inactive(deactivatingValue) });
}

/**
 * Switches an inactive slot to active. An active slot is left as it is.
 *
 * @template A The type of the active value
 * @template I The type of the inactive value
 * @param self The slot to activate
 * @param activatingValue The value for the active state
 * @returns The same slot, now active
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Inactive, unwrap } from "@sekhmet/enum/latch/mini";
 * import { activate, latchSlot, state } from "@sekhmet/enum/latch-slot/mini";
 *
 * const slot = latchSlot<number, string>(Inactive("paused"));
 * activate(slot, 42);
 *
 * assertEquals(unwrap(state(slot)), 42);
 * ```
 */
export function activate<A, I>(
	self: LatchSlot<A, I>,
	activatingValue: A,
): LatchSlot<A, I> {
	return activateWith(self, () => activatingValue);
}

/**
 * Switches an inactive slot to active, computing the active value from the
 * inactive one. An active slot is left as it is.
 *
 * @template A The type of the active value
 * @template I The type of the inactive value
 * @param self The slot to activate
 * @param activatingFn Computes the active value from the inactive one
 * @returns The same slot, now active
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Inactive, unwrap } from "@sekhmet/enum/latch/mini";
 * import { activateWith, latchSlot, state } from "@sekhmet/enum/latch-slot/mini";
 *
 * const slot = latchSlot<number, string>(Inactive("42"));
 * activateWith(slot, (s) => parseInt(s, 10));
 *
 * assertEquals(unwrap(state(slot)), 42);
 * ```
 */
export function activateWith<A, I>(
	self: LatchSlot<A, I>,
	activatingFn: (inactiveValue: I) => A,
): LatchSlot<A, I> {
	return match(state(self))({
		Active: () => self,
		Inactive(inactiveValue) {
			swap({ slot: self, next: Active(activatingFn(inactiveValue)) });

			return self;
		},
	});
}

/**
 * Switches an inactive slot to active with the option's value, if it has one.
 *
 * @template A The type of the active value
 * @template I The type of the inactive value
 * @param self The slot to activate
 * @param option The value for the active state, if any
 * @returns The same slot
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Inactive, unwrap, unwrapInactive } from "@sekhmet/enum/latch/mini";
 * import { activateIf, latchSlot, state } from "@sekhmet/enum/latch-slot/mini";
 * import { None, Some } from "@sekhmet/enum/option/mini";
 *
 * const slot = latchSlot<number, string>(Inactive("paused"));
 * activateIf(slot, None()); // no change
 * assertEquals(unwrapInactive(state(slot)), "paused");
 *
 * activateIf(slot, Some(42)); // activates
 * assertEquals(unwrap(state(slot)), 42);
 * ```
 */
export function activateIf<A, I>(
	self: LatchSlot<A, I>,
	option: Option<A>,
): LatchSlot<A, I> {
	return match(option)({
		Some: (activatingValue) => activate(self, activatingValue),
		None: () => self,
	});
}

/**
 * Asks the inactive value whether to switch an inactive slot to active, and
 * with what. An active slot is left as it is, and nothing is asked.
 *
 * @template A The type of the active value
 * @template I The type of the inactive value
 * @param self The slot to activate
 * @param option Takes the inactive value and returns the active one, if any
 * @returns The same slot
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Inactive, unwrap } from "@sekhmet/enum/latch/mini";
 * import { activateWhen, latchSlot, state } from "@sekhmet/enum/latch-slot/mini";
 * import { None, Some } from "@sekhmet/enum/option/mini";
 *
 * const slot = latchSlot<number, string>(Inactive("42"));
 * activateWhen(slot, (s) => (/^\d+$/.test(s) ? Some(parseInt(s, 10)) : None()));
 *
 * assertEquals(unwrap(state(slot)), 42);
 * ```
 */
export function activateWhen<A, I>(
	self: LatchSlot<A, I>,
	option: (inactiveValue: I) => Option<A>,
): LatchSlot<A, I> {
	return match(state(self))({
		Active: () => self,
		Inactive: (inactiveValue) => activateIf(self, option(inactiveValue)),
	});
}

/**
 * Makes the slot active with the given value, whatever it was, and returns the
 * latch it held.
 *
 * @template A The type of the active value
 * @template I The type of the inactive value
 * @param self The slot to activate
 * @param activatingValue The value for the active state
 * @returns The latch the slot held
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Inactive, unwrap, unwrapInactive } from "@sekhmet/enum/latch/mini";
 * import { activateReplace, latchSlot, state } from "@sekhmet/enum/latch-slot/mini";
 *
 * const slot = latchSlot<number, string>(Inactive("paused"));
 * const previous = activateReplace(slot, 42);
 *
 * assertEquals(unwrap(state(slot)), 42);
 * assertEquals(unwrapInactive(previous), "paused");
 * ```
 */
export function activateReplace<A, I>(
	self: LatchSlot<A, I>,
	activatingValue: A,
): Latch<A, I> {
	return swap({ slot: self, next: Active(activatingValue) });
}
