/**
 * Getting the residue or the value out of a recoverable state, named after its
 * variants: `expectHandled`/`unwrapHandled` panic on an `Unhandled` state,
 * and `expectUnhandled`/`unwrapUnhandled` on a `Handled` one; `handledOr`,
 * `handledOrElse`, `unhandledOr` and `unhandledOrElse` take a fallback.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { panic } from "@sekhmet/panic/mini/core";
import type { Recoverable } from "./core.ts";

/**
 * Returns the residue of a `Handled` state, or panics with `message` on an
 * `Unhandled` one.
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 * @param self The state to unwrap
 * @param message The panic's message if the state is `Unhandled`
 * @returns The residue
 * @throws {Panic} With `message`, and the state as its cause, if it is `Unhandled`
 */
export function expectHandled<T, R>(
	self: Recoverable<T, R>,
	message: string,
): R {
	return match(self)({
		Unhandled: () => panic({ message, cause: self }),
		Handled: (held) => held,
	});
}

/**
 * Returns the residue of a `Handled` state, or panics on an `Unhandled`
 * one. Prefer {@linkcode expectHandled}, whose message says why it should
 * have been handled.
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 * @param self The state to unwrap
 * @returns The residue
 * @throws {Panic} "Recoverable unwrap failed!", with the state as its cause, if it is `Unhandled`
 */
export function unwrapHandled<T, R>(self: Recoverable<T, R>): R {
	return expectHandled(self, "Recoverable unwrap failed!");
}

/**
 * Returns the residue of a `Handled` state, or `fallback` for an
 * `Unhandled` one.
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 * @param self The state to read
 * @param fallback The value to return for an `Unhandled` state
 * @returns The residue, or `fallback`
 */
export function handledOr<T, R>(self: Recoverable<T, R>, fallback: R): R {
	return match(self)({
		Unhandled: () => fallback,
		Handled: (held) => held,
	});
}

/**
 * Returns the residue of a `Handled` state, or computes one from the value
 * an `Unhandled` one holds.
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 * @param self The state to read
 * @param fallback Turns the value into a residue
 * @returns The residue, or `fallback`'s value
 */
export function handledOrElse<T, R>(
	self: Recoverable<T, R>,
	fallback: (value: T) => R,
): R {
	return match(self)({
		Unhandled: fallback,
		Handled: (held) => held,
	});
}

/**
 * Returns the value of an `Unhandled` state, or panics with `message` on a
 * `Handled` one.
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 * @param self The state to unwrap
 * @param message The panic's message if the state is `Handled`
 * @returns The value
 * @throws {Panic} With `message`, and the state as its cause, if it is `Handled`
 */
export function expectUnhandled<T, R>(
	self: Recoverable<T, R>,
	message: string,
): T {
	return match(self)({
		Unhandled: (held) => held,
		Handled: () => panic({ message, cause: self }),
	});
}

/**
 * Returns the value of an `Unhandled` state, or panics on a `Handled` one.
 * Prefer {@linkcode expectUnhandled}, whose message says why it should still be
 * unhandled.
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 * @param self The state to unwrap
 * @returns The value
 * @throws {Panic} "Recoverable unwrap failed!", with the state as its cause, if it is `Handled`
 */
export function unwrapUnhandled<T, R>(self: Recoverable<T, R>): T {
	return expectUnhandled(self, "Recoverable unwrap failed!");
}

/**
 * Returns the value of an `Unhandled` state, or `fallback` for a `Handled`
 * one.
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 * @param self The state to read
 * @param fallback The value to return for a `Handled` state
 * @returns The value, or `fallback`
 */
export function unhandledOr<T, R>(self: Recoverable<T, R>, fallback: T): T {
	return match(self)({
		Unhandled: (held) => held,
		Handled: () => fallback,
	});
}

/**
 * Returns the value of an `Unhandled` state, or computes one from the
 * residue a `Handled` one holds.
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 * @param self The state to read
 * @param fallback Turns the residue into a value
 * @returns The value, or `fallback`'s value
 */
export function unhandledOrElse<T, R>(
	self: Recoverable<T, R>,
	fallback: (residue: R) => T,
): T {
	return match(self)({
		Unhandled: (held) => held,
		Handled: fallback,
	});
}
