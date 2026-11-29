/**
 * Getting the residue or the value out of an issue state, with the issue's
 * own names: `expectResidue`/`unwrapResidue` panic on an `Unhandled` state,
 * and `expectValue`/`unwrapValue` on a `Handled` one; `residueOr`,
 * `residueOrElse`, `valueOr` and `valueOrElse` take a fallback.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { panic } from "@sekhmet/panic/mini/core";
import type { IssueState } from "./core.ts";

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
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { expectResidue, Handled, type IssueState, Unhandled } from "@sekhmet/issue/state/mini";
 *
 * const pending: IssueState<string, number> = Unhandled("app.json");
 * const done: IssueState<string, number> = Handled(8080);
 *
 * assertThrows(() => expectResidue(pending, "the config must be loaded"), Error, "the config must be loaded");
 * assertEquals(expectResidue(done, "the config must be loaded"), 8080);
 * ```
 */
export function expectResidue<T, R>(
	self: IssueState<T, R>,
	message: string,
): R {
	return match(self)({
		Unhandled: () => panic({ message, cause: self }),
		Handled: (held) => held,
	});
}

/**
 * Returns the residue of a `Handled` state, or panics on an `Unhandled`
 * one. Prefer {@linkcode expectResidue}, whose message says why it should
 * have been handled.
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 * @param self The state to unwrap
 * @returns The residue
 * @throws {Panic} "IssueState unwrap failed!", with the state as its cause, if it is `Unhandled`
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Handled, type IssueState, Unhandled, unwrapResidue } from "@sekhmet/issue/state/mini";
 *
 * const pending: IssueState<string, number> = Unhandled("app.json");
 * const done: IssueState<string, number> = Handled(8080);
 *
 * assertThrows(() => unwrapResidue(pending), Error, "IssueState unwrap failed!");
 * assertEquals(unwrapResidue(done), 8080);
 * ```
 */
export function unwrapResidue<T, R>(self: IssueState<T, R>): R {
	return expectResidue(self, "IssueState unwrap failed!");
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
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { type IssueState, residueOr, Unhandled } from "@sekhmet/issue/state/mini";
 *
 * const pending: IssueState<string, number> = Unhandled("app.json");
 *
 * assertEquals(residueOr(pending, 8080), 8080);
 * ```
 */
export function residueOr<T, R>(self: IssueState<T, R>, fallback: R): R {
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
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { type IssueState, residueOrElse, Unhandled } from "@sekhmet/issue/state/mini";
 *
 * const pending: IssueState<string, number> = Unhandled("dev.json");
 *
 * assertEquals(residueOrElse(pending, (path) => (path === "dev.json" ? 3000 : 80)), 3000);
 * ```
 */
export function residueOrElse<T, R>(
	self: IssueState<T, R>,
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
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { expectValue, Handled, type IssueState, Unhandled } from "@sekhmet/issue/state/mini";
 *
 * const pending: IssueState<string, number> = Unhandled("app.json");
 * const done: IssueState<string, number> = Handled(8080);
 *
 * assertEquals(expectValue(pending, "the config must still be missing"), "app.json");
 * assertThrows(() => expectValue(done, "the config must still be missing"), Error, "the config must still be missing");
 * ```
 */
export function expectValue<T, R>(self: IssueState<T, R>, message: string): T {
	return match(self)({
		Unhandled: (held) => held,
		Handled: () => panic({ message, cause: self }),
	});
}

/**
 * Returns the value of an `Unhandled` state, or panics on a `Handled` one.
 * Prefer {@linkcode expectValue}, whose message says why it should still be
 * unhandled.
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 * @param self The state to unwrap
 * @returns The value
 * @throws {Panic} "IssueState unwrap failed!", with the state as its cause, if it is `Handled`
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Handled, type IssueState, Unhandled, unwrapValue } from "@sekhmet/issue/state/mini";
 *
 * const pending: IssueState<string, number> = Unhandled("app.json");
 * const done: IssueState<string, number> = Handled(8080);
 *
 * assertEquals(unwrapValue(pending), "app.json");
 * assertThrows(() => unwrapValue(done), Error, "IssueState unwrap failed!");
 * ```
 */
export function unwrapValue<T, R>(self: IssueState<T, R>): T {
	return expectValue(self, "IssueState unwrap failed!");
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
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Handled, type IssueState, valueOr } from "@sekhmet/issue/state/mini";
 *
 * const done: IssueState<string, number> = Handled(8080);
 *
 * assertEquals(valueOr(done, "app.json"), "app.json");
 * ```
 */
export function valueOr<T, R>(self: IssueState<T, R>, fallback: T): T {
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
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Handled, type IssueState, valueOrElse } from "@sekhmet/issue/state/mini";
 *
 * const done: IssueState<string, number> = Handled(8080);
 *
 * assertEquals(valueOrElse(done, (port) => `port ${port}`), "port 8080");
 * ```
 */
export function valueOrElse<T, R>(
	self: IssueState<T, R>,
	fallback: (residue: R) => T,
): T {
	return match(self)({
		Unhandled: (held) => held,
		Handled: fallback,
	});
}
