/**
 * Testing a recoverable state: `isUnhandled` and `isHandled`, which narrow the
 * state to its variant, and their `…And` forms, which also test the value
 * or residue it holds.
 *
 * A state is an immutable snapshot, so a narrowing on it stays true: read
 * one from a slot with `state`, and narrow that, rather than the slot,
 * which handling switches in place.
 *
 * @module
 */

import {
	type Enum,
	type Isolate,
	isolate,
	isolateAnd,
} from "@sekhmet/enum/core/mini";
import type { Recoverable, RecoverableVariants } from "./core.ts";

/**
 * Checks whether the state is `Unhandled`.
 *
 * Narrows the variant, so its value can be read directly.
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 * @param self The state to check
 * @returns Whether it is `Unhandled`
 */
export function isUnhandled<T, R>(
	self: Recoverable<T, R>,
): self is Enum<Isolate<RecoverableVariants<T, R>, "Unhandled">> &
	Recoverable<T, R> {
	return isolate(self, "Unhandled");
}

/**
 * Checks whether the state is `Unhandled`, with a value that satisfies
 * `predicate`.
 *
 * Narrows the variant, as {@linkcode isUnhandled} does, unless the state is
 * already narrowed to `Unhandled`: then it returns a plain boolean, so a
 * failing predicate leaves the state as it was instead of collapsing it to
 * `never` in the false branch.
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 * @param self The state to check
 * @param predicate Tests the value
 * @returns Whether it is `Unhandled` and the predicate holds
 */
export function isUnhandledAnd<T, R>(
	self: Enum<Isolate<RecoverableVariants<T, R>, "Unhandled">> &
		Recoverable<T, R>,
	predicate: (value: T) => boolean,
): boolean;
/**
 * Checks whether the state is `Unhandled`, with a value that satisfies
 * `predicate`, narrowing the variant when it is: the form for a state not
 * yet narrowed to `Unhandled`.
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 * @param self The state to check
 * @param predicate Tests the value
 * @returns Whether it is `Unhandled` and the predicate holds
 */
export function isUnhandledAnd<T, R>(
	self: Recoverable<T, R>,
	predicate: (value: T) => boolean,
): self is Enum<Isolate<RecoverableVariants<T, R>, "Unhandled">> &
	Recoverable<T, R>;
export function isUnhandledAnd<T, R>(
	self: Recoverable<T, R>,
	predicate: (value: T) => boolean,
): boolean {
	return isolateAnd(self, "Unhandled", predicate);
}

/**
 * Checks whether the state is `Handled`.
 *
 * Narrows the variant, so its residue can be read directly.
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 * @param self The state to check
 * @returns Whether it is `Handled`
 */
export function isHandled<T, R>(
	self: Recoverable<T, R>,
): self is Enum<Isolate<RecoverableVariants<T, R>, "Handled">> &
	Recoverable<T, R> {
	return isolate(self, "Handled");
}

/**
 * Checks whether the state is `Handled`, with a residue that satisfies
 * `predicate`.
 *
 * Narrows the variant, as {@linkcode isHandled} does, unless the state is
 * already narrowed to `Handled`: then it returns a plain boolean, so a
 * failing predicate leaves the state as it was instead of collapsing it to
 * `never` in the false branch.
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 * @param self The state to check
 * @param predicate Tests the residue
 * @returns Whether it is `Handled` and the predicate holds
 */
export function isHandledAnd<T, R>(
	self: Enum<Isolate<RecoverableVariants<T, R>, "Handled">> & Recoverable<T, R>,
	predicate: (residue: R) => boolean,
): boolean;
/**
 * Checks whether the state is `Handled`, with a residue that satisfies
 * `predicate`, narrowing the variant when it is: the form for a state not
 * yet narrowed to `Handled`.
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 * @param self The state to check
 * @param predicate Tests the residue
 * @returns Whether it is `Handled` and the predicate holds
 */
export function isHandledAnd<T, R>(
	self: Recoverable<T, R>,
	predicate: (residue: R) => boolean,
): self is Enum<Isolate<RecoverableVariants<T, R>, "Handled">> &
	Recoverable<T, R>;
export function isHandledAnd<T, R>(
	self: Recoverable<T, R>,
	predicate: (residue: R) => boolean,
): boolean {
	return isolateAnd(self, "Handled", predicate);
}
