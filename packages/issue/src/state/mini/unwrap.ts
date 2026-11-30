/**
 * Getting the residue or the value out of an issue state, named after its
 * variants: `expectHandled`/`unwrapHandled` panic on an `Unhandled` state,
 * and `expectUnhandled`/`unwrapUnhandled` on a `Handled` one; `handledOr`,
 * `handledOrElse`, `unhandledOr` and `unhandledOrElse` take a fallback.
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
 * import { expectHandled, Handled, type IssueState, Unhandled } from "@sekhmet/issue/state/mini";
 *
 * const pending: IssueState<string, number> = Unhandled("app.json");
 * const done: IssueState<string, number> = Handled(8080);
 *
 * assertThrows(() => expectHandled(pending, "the config must be loaded"), Error, "the config must be loaded");
 * assertEquals(expectHandled(done, "the config must be loaded"), 8080);
 * ```
 */
export function expectHandled<T, R>(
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
 * one. Prefer {@linkcode expectHandled}, whose message says why it should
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
 * import { Handled, type IssueState, Unhandled, unwrapHandled } from "@sekhmet/issue/state/mini";
 *
 * const pending: IssueState<string, number> = Unhandled("app.json");
 * const done: IssueState<string, number> = Handled(8080);
 *
 * assertThrows(() => unwrapHandled(pending), Error, "IssueState unwrap failed!");
 * assertEquals(unwrapHandled(done), 8080);
 * ```
 */
export function unwrapHandled<T, R>(self: IssueState<T, R>): R {
	return expectHandled(self, "IssueState unwrap failed!");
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
 * import { type IssueState, handledOr, Unhandled } from "@sekhmet/issue/state/mini";
 *
 * const pending: IssueState<string, number> = Unhandled("app.json");
 *
 * assertEquals(handledOr(pending, 8080), 8080);
 * ```
 */
export function handledOr<T, R>(self: IssueState<T, R>, fallback: R): R {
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
 * import { type IssueState, handledOrElse, Unhandled } from "@sekhmet/issue/state/mini";
 *
 * const pending: IssueState<string, number> = Unhandled("dev.json");
 *
 * assertEquals(handledOrElse(pending, (path) => (path === "dev.json" ? 3000 : 80)), 3000);
 * ```
 */
export function handledOrElse<T, R>(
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
 * import { expectUnhandled, Handled, type IssueState, Unhandled } from "@sekhmet/issue/state/mini";
 *
 * const pending: IssueState<string, number> = Unhandled("app.json");
 * const done: IssueState<string, number> = Handled(8080);
 *
 * assertEquals(expectUnhandled(pending, "the config must still be missing"), "app.json");
 * assertThrows(() => expectUnhandled(done, "the config must still be missing"), Error, "the config must still be missing");
 * ```
 */
export function expectUnhandled<T, R>(
	self: IssueState<T, R>,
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
 * @throws {Panic} "IssueState unwrap failed!", with the state as its cause, if it is `Handled`
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Handled, type IssueState, Unhandled, unwrapUnhandled } from "@sekhmet/issue/state/mini";
 *
 * const pending: IssueState<string, number> = Unhandled("app.json");
 * const done: IssueState<string, number> = Handled(8080);
 *
 * assertEquals(unwrapUnhandled(pending), "app.json");
 * assertThrows(() => unwrapUnhandled(done), Error, "IssueState unwrap failed!");
 * ```
 */
export function unwrapUnhandled<T, R>(self: IssueState<T, R>): T {
	return expectUnhandled(self, "IssueState unwrap failed!");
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
 * import { Handled, type IssueState, unhandledOr } from "@sekhmet/issue/state/mini";
 *
 * const done: IssueState<string, number> = Handled(8080);
 *
 * assertEquals(unhandledOr(done, "app.json"), "app.json");
 * ```
 */
export function unhandledOr<T, R>(self: IssueState<T, R>, fallback: T): T {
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
 * import { Handled, type IssueState, unhandledOrElse } from "@sekhmet/issue/state/mini";
 *
 * const done: IssueState<string, number> = Handled(8080);
 *
 * assertEquals(unhandledOrElse(done, (port) => `port ${port}`), "port 8080");
 * ```
 */
export function unhandledOrElse<T, R>(
	self: IssueState<T, R>,
	fallback: (residue: R) => T,
): T {
	return match(self)({
		Unhandled: (held) => held,
		Handled: fallback,
	});
}
