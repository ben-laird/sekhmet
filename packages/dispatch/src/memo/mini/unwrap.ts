/**
 * Getting a value out of a memo: for `Value` and `Poisoned`, `expect…` and
 * `unwrap…` return what it holds and panic otherwise, and `unwrap…Or` and
 * `unwrap…OrElse` take a fallback. `Unset` holds nothing, so it has none.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { panic } from "@sekhmet/panic/mini/core";
import type { Memo } from "./core.ts";

/**
 * Returns the value of `Value`, or panics with `message` otherwise.
 *
 * @param self The memo to unwrap
 * @param message The panic's message if it is not `Value`
 * @returns The value
 * @throws {Panic} With `message`, and the memo as its cause, otherwise
 */
export function expectValue<T>(self: Memo<T>, message: string): T {
	return match(self)({
		Unset: () => panic({ message, cause: self }),
		Value: (value) => value,
		Poisoned: () => panic({ message, cause: self }),
	});
}

/**
 * Returns the value of `Value`, or panics otherwise. Prefer
 * {@linkcode expectValue}, whose message says why it should be `Value`.
 *
 * @param self The memo to unwrap
 * @returns The value
 * @throws {Panic} Memo unwrapValue failed!, with the memo as its cause,
 *   otherwise
 */
export function unwrapValue<T>(self: Memo<T>): T {
	return expectValue(self, "Memo unwrapValue failed!");
}

/**
 * Returns the value of `Value`, or `fallback` otherwise.
 *
 * @param self The memo to unwrap
 * @param fallback The value to return if it is not `Value`
 * @returns The value, or `fallback`
 */
export function unwrapValueOr<T>(self: Memo<T>, fallback: T): T {
	return match(self)({
		Unset: () => fallback,
		Value: (value) => value,
		Poisoned: () => fallback,
	});
}

/**
 * Returns the value of `Value`, or computes one from the memo otherwise.
 *
 * @param self The memo to unwrap
 * @param fallback Computes the value from the memo, if it is not `Value`
 * @returns The value, or `fallback`'s
 */
export function unwrapValueOrElse<T>(
	self: Memo<T>,
	fallback: (other: Memo<T>) => T,
): T {
	return match(self)({
		Unset: () => fallback(self),
		Value: (value) => value,
		Poisoned: () => fallback(self),
	});
}

/**
 * Returns the thrown payload of `Poisoned`, or panics with `message`
 * otherwise.
 *
 * @param self The memo to unwrap
 * @param message The panic's message if it is not `Poisoned`
 * @returns The thrown payload
 * @throws {Panic} With `message`, and the memo as its cause, otherwise
 */
export function expectPoisoned<T>(self: Memo<T>, message: string): unknown {
	return match(self)({
		Unset: () => panic({ message, cause: self }),
		Value: () => panic({ message, cause: self }),
		Poisoned: (payload) => payload,
	});
}

/**
 * Returns the thrown payload of `Poisoned`, or panics otherwise. Prefer
 * {@linkcode expectPoisoned}, whose message says why it should be
 * `Poisoned`.
 *
 * @param self The memo to unwrap
 * @returns The thrown payload
 * @throws {Panic} Memo unwrapPoisoned failed!, with the memo as its cause,
 *   otherwise
 */
export function unwrapPoisoned<T>(self: Memo<T>): unknown {
	return expectPoisoned(self, "Memo unwrapPoisoned failed!");
}

/**
 * Returns the thrown payload of `Poisoned`, or `fallback` otherwise.
 *
 * @param self The memo to unwrap
 * @param fallback The payload to return if it is not `Poisoned`
 * @returns The thrown payload, or `fallback`
 */
export function unwrapPoisonedOr<T>(self: Memo<T>, fallback: unknown): unknown {
	return match(self)({
		Unset: () => fallback,
		Value: () => fallback,
		Poisoned: (payload) => payload,
	});
}

/**
 * Returns the thrown payload of `Poisoned`, or computes one from the memo
 * otherwise.
 *
 * @param self The memo to unwrap
 * @param fallback Computes the payload from the memo, if it is not
 *   `Poisoned`
 * @returns The thrown payload, or `fallback`'s
 */
export function unwrapPoisonedOrElse<T>(
	self: Memo<T>,
	fallback: (other: Memo<T>) => unknown,
): unknown {
	return match(self)({
		Unset: () => fallback(self),
		Value: () => fallback(self),
		Poisoned: (payload) => payload,
	});
}
