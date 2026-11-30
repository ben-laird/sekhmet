/**
 * Writing to an option slot: `insert`, `getOrInsert`, `getOrInsertWith`,
 * `take`, `takeIf` and `replace`. Each makes the slot hold another option and
 * leaves the one it held unchanged.
 *
 * @module
 */

import { getStructParams } from "@sekhmet/primordials/struct";
import { match } from "@/src/core/mini/exit.ts";
import { filter } from "@/src/option/mini/combinators.ts";
import { None, type Option, Some } from "@/src/option/mini/core.ts";
import { isSome } from "@/src/option/mini/predicates.ts";
import { state } from "./accessors.ts";
import type { OptionSlot } from "./core.ts";

/** Makes the slot hold `next`, and returns the option it held. */
function swap<T>({
	slot,
	next,
}: {
	readonly slot: OptionSlot<T>;
	readonly next: Option<T>;
}): Option<T> {
	const params = getStructParams(slot);
	const previous = params.state;
	params.state = next;

	return previous;
}

/**
 * Inserts a value into the slot, replacing any value it held, and returns the
 * inserted value.
 *
 * @template T The type of the value the slot may hold
 * @param self The slot to insert into
 * @param value The value to insert
 * @returns The inserted value
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { None, unwrap } from "@sekhmet/enum/option/mini";
 * import { insert, optionSlot, state } from "@sekhmet/enum/option-slot/mini";
 *
 * const slot = optionSlot<number>(None());
 *
 * assertEquals(insert(slot, 42), 42);
 * assertEquals(unwrap(state(slot)), 42);
 * ```
 */
export function insert<T>(self: OptionSlot<T>, value: T): T {
	swap({ slot: self, next: Some(value) });

	return value;
}

/**
 * Returns the value the slot holds, or inserts the given value and returns it.
 *
 * @template T The type of the value the slot may hold
 * @param self The slot to read or insert into
 * @param value The value to insert if the slot is empty
 * @returns The value that was already there, or the newly inserted one
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { None, Some, unwrap } from "@sekhmet/enum/option/mini";
 * import { getOrInsert, optionSlot, state } from "@sekhmet/enum/option-slot/mini";
 *
 * const empty = optionSlot<number>(None());
 * assertEquals(getOrInsert(empty, 5), 5);
 * assertEquals(unwrap(state(empty)), 5);
 *
 * const full = optionSlot(Some(10));
 * assertEquals(getOrInsert(full, 5), 10);
 * assertEquals(unwrap(state(full)), 10); // unchanged
 * ```
 */
export function getOrInsert<T>(self: OptionSlot<T>, value: T): T {
	return match(state(self))({
		Some: (held) => held,
		None: () => insert(self, value),
	});
}

/**
 * Returns the value the slot holds, or calls `creator`, inserts what it
 * returns, and returns that. `creator` is only called when the slot is empty.
 *
 * @template T The type of the value the slot may hold
 * @param self The slot to read or insert into
 * @param creator Creates the value to insert if the slot is empty
 * @returns The value that was already there, or the newly inserted one
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { None, unwrap } from "@sekhmet/enum/option/mini";
 * import { getOrInsertWith, optionSlot, state } from "@sekhmet/enum/option-slot/mini";
 *
 * let calls = 0;
 * const create = () => {
 * 	calls++;
 * 	return 5;
 * };
 *
 * const slot = optionSlot<number>(None());
 * assertEquals(getOrInsertWith(slot, create), 5); // calls create
 * assertEquals(unwrap(state(slot)), 5);
 *
 * assertEquals(getOrInsertWith(slot, create), 5); // doesn't call create
 * assertEquals(calls, 1);
 * ```
 */
export function getOrInsertWith<T>(self: OptionSlot<T>, creator: () => T): T {
	return match(state(self))({
		Some: (held) => held,
		None: () => insert(self, creator()),
	});
}

/**
 * Empties the slot, and returns the option it held.
 *
 * @template T The type of the value the slot may hold
 * @param self The slot to take from
 * @returns `Some(value)` if the slot held a value, otherwise `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Some, unwrap, unwrapOr } from "@sekhmet/enum/option/mini";
 * import { isNone, optionSlot, take } from "@sekhmet/enum/option-slot/mini";
 *
 * const slot = optionSlot(Some(42));
 *
 * assertEquals(unwrap(take(slot)), 42);
 * assertEquals(isNone(slot), true);
 * assertEquals(unwrapOr(take(slot), 0), 0);
 * ```
 */
export function take<T>(self: OptionSlot<T>): Option<T> {
	return swap({ slot: self, next: None() });
}

/**
 * Empties the slot if the value it holds satisfies the predicate, and returns
 * that value. Otherwise the slot is unchanged and `None` is returned.
 *
 * The predicate may be a type guard, which narrows the value taken.
 *
 * @template T The type of the value the slot may hold
 * @template U The type a type-guard predicate narrows the value to
 * @param self The slot to take from
 * @param predicate Tests the value, as a type guard or a boolean predicate
 * @returns `Some(value)` if the slot held a value that passed, otherwise `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { type Option, Some, unwrap, unwrapOr } from "@sekhmet/enum/option/mini";
 * import { isNone, optionSlot, state, takeIf } from "@sekhmet/enum/option-slot/mini";
 *
 * const slot = optionSlot<number | string>(Some(42));
 * const isString = (value: number | string): value is string =>
 * 	typeof value === "string";
 *
 * const text: Option<string> = takeIf(slot, isString);
 * assertEquals(unwrapOr(text, "none"), "none");
 * assertEquals(unwrap(state(slot)), 42); // unchanged
 *
 * assertEquals(unwrap(takeIf(slot, (value) => value !== 0)), 42);
 * assertEquals(isNone(slot), true);
 * ```
 */
export function takeIf<T, U extends T>(
	self: OptionSlot<T>,
	predicate: ((value: T) => value is U) | ((value: T) => boolean),
): Option<U> {
	const taken = filter(state(self), predicate);

	if (isSome(taken)) {
		take(self);
	}

	return taken;
}

/**
 * Makes the slot hold `Some(value)`, and returns the option it held.
 *
 * @template T The type of the value the slot may hold
 * @param self The slot to replace the value of
 * @param value The new value
 * @returns `Some(value)` with the old value, or `None` if the slot was empty
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { None, unwrap, unwrapOr } from "@sekhmet/enum/option/mini";
 * import { optionSlot, replace, state } from "@sekhmet/enum/option-slot/mini";
 *
 * const slot = optionSlot<number>(None());
 *
 * assertEquals(unwrapOr(replace(slot, 5), 0), 0);
 * assertEquals(unwrap(replace(slot, 10)), 5);
 * assertEquals(unwrap(state(slot)), 10);
 * ```
 */
export function replace<T>(self: OptionSlot<T>, value: T): Option<T> {
	return swap({ slot: self, next: Some(value) });
}
