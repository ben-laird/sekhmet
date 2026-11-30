/**
 * Testing a memo: `isUnset`, `isValue` and `isPoisoned`, with an `…And`
 * form for each variant that holds a value.
 *
 * @module
 */

import {
	type Enum,
	type Isolate,
	isolate,
	isolateAnd,
} from "@sekhmet/enum/core/mini";
import type { Memo, MemoVariants } from "./core.ts";

/**
 * Checks whether a memo's computation hasn't run yet.
 *
 * @param self The memo to check
 * @returns Whether it is `Unset`
 */
export function isUnset<T>(
	self: Memo<T>,
): self is Enum<Isolate<MemoVariants<T>, "Unset">> & Memo<T> {
	return isolate(self, "Unset");
}

/**
 * Checks whether a memo holds its computation's value.
 *
 * Narrows the variant, so the value can be read directly.
 *
 * @param self The memo to check
 * @returns Whether it is `Value`
 */
export function isValue<T>(
	self: Memo<T>,
): self is Enum<Isolate<MemoVariants<T>, "Value">> & Memo<T> {
	return isolate(self, "Value");
}

/**
 * Checks whether a memo holds a value that satisfies a predicate.
 *
 * On a memo already narrowed to that variant, it returns a plain boolean,
 * so a failing predicate leaves the memo as it was instead of collapsing it
 * to `never` in the false branch; otherwise it narrows the variant, as the
 * guard below does.
 *
 * @param self The memo to check
 * @param predicate Tests the value
 * @returns Whether it is `Value` and the predicate holds
 */
export function isValueAnd<T>(
	self: Enum<Isolate<MemoVariants<T>, "Value">> & Memo<T>,
	predicate: (value: T) => boolean,
): boolean;
/**
 * Checks whether a memo is `Value`, with a value that satisfies a
 * predicate, narrowing the variant when it is: the form for a memo not yet
 * narrowed to `Value`.
 *
 * @param self The memo to check
 * @param predicate Tests the value
 * @returns Whether it is `Value` and the predicate holds
 */
export function isValueAnd<T>(
	self: Memo<T>,
	predicate: (value: T) => boolean,
): self is Enum<Isolate<MemoVariants<T>, "Value">> & Memo<T>;
export function isValueAnd<T>(
	self: Memo<T>,
	predicate: (value: T) => boolean,
): boolean {
	return isolateAnd(self, "Value", predicate);
}

/**
 * Checks whether a memo was poisoned by a throw.
 *
 * Narrows the variant, so the thrown payload can be read directly.
 *
 * @param self The memo to check
 * @returns Whether it is `Poisoned`
 */
export function isPoisoned<T>(
	self: Memo<T>,
): self is Enum<Isolate<MemoVariants<T>, "Poisoned">> & Memo<T> {
	return isolate(self, "Poisoned");
}

/**
 * Checks whether a memo was poisoned by a payload that satisfies a
 * predicate.
 *
 * On a memo already narrowed to that variant, it returns a plain boolean,
 * so a failing predicate leaves the memo as it was instead of collapsing it
 * to `never` in the false branch; otherwise it narrows the variant, as the
 * guard below does.
 *
 * @param self The memo to check
 * @param predicate Tests the thrown payload
 * @returns Whether it is `Poisoned` and the predicate holds
 */
export function isPoisonedAnd<T>(
	self: Enum<Isolate<MemoVariants<T>, "Poisoned">> & Memo<T>,
	predicate: (payload: unknown) => boolean,
): boolean;
/**
 * Checks whether a memo is `Poisoned`, by a payload that satisfies a
 * predicate, narrowing the variant when it is: the form for a memo not yet
 * narrowed to `Poisoned`.
 *
 * @param self The memo to check
 * @param predicate Tests the thrown payload
 * @returns Whether it is `Poisoned` and the predicate holds
 */
export function isPoisonedAnd<T>(
	self: Memo<T>,
	predicate: (payload: unknown) => boolean,
): self is Enum<Isolate<MemoVariants<T>, "Poisoned">> & Memo<T>;
export function isPoisonedAnd<T>(
	self: Memo<T>,
	predicate: (payload: unknown) => boolean,
): boolean {
	return isolateAnd(self, "Poisoned", predicate);
}
