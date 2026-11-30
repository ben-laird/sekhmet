/**
 * Getting the residue or the value out of an issue:
 * `expectHandled`/`unwrapHandled` panic while it is unhandled, and
 * `expectUnhandled`/`unwrapUnhandled` once it is handled (handling drops the
 * value); `handledOr`, `handledOrElse`, `unhandledOr` and `unhandledOrElse` take a
 * fallback. None of them handles the issue.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { panic } from "@sekhmet/panic/mini/core";
import { state } from "./accessors.ts";
import type { Issue } from "./core.ts";

/**
 * Returns the residue of a handled issue, or panics with `message` while it
 * is unhandled.
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 * @param self The issue to unwrap
 * @param message The panic's message if the issue is unhandled
 * @returns The residue
 * @throws {Panic} With `message`, and the issue as its cause, if it is unhandled
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { expectHandled, handle, issue } from "@sekhmet/issue/issue/mini";
 *
 * const notFound = issue<string, number>({ value: "app.json", code: "config/NotFound", message: "No config file." });
 * assertThrows(() => expectHandled(notFound, "the config must be loaded"), Error, "the config must be loaded");
 *
 * handle(notFound, 8080);
 * assertEquals(expectHandled(notFound, "the config must be loaded"), 8080);
 * ```
 */
export function expectHandled<T, R>(self: Issue<T, R>, message: string): R {
	return match(state(self))({
		Unhandled: () => panic({ message, cause: self }),
		Handled: (residue) => residue,
	});
}

/**
 * Returns the residue of a handled issue, or panics while it is unhandled.
 * Prefer {@linkcode expectHandled}, whose message says why it should have
 * been handled.
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 * @param self The issue to unwrap
 * @returns The residue
 * @throws {Panic} "Issue unwrap failed!", with the issue as its cause, if it is unhandled
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { handle, issue, unwrapHandled } from "@sekhmet/issue/issue/mini";
 *
 * const notFound = issue<string, number>({ value: "app.json", code: "config/NotFound", message: "No config file." });
 * assertThrows(() => unwrapHandled(notFound), Error, "Issue unwrap failed!");
 *
 * handle(notFound, 8080);
 * assertEquals(unwrapHandled(notFound), 8080);
 * ```
 */
export function unwrapHandled<T, R>(self: Issue<T, R>): R {
	return expectHandled(self, "Issue unwrap failed!");
}

/**
 * Returns the residue of a handled issue, or `fallback` while it is
 * unhandled. The issue stays unhandled.
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 * @param self The issue to read
 * @param fallback The value to return while it is unhandled
 * @returns The residue, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { issue, handledOr } from "@sekhmet/issue/issue/mini";
 *
 * const notFound = issue<string, number>({ value: "app.json", code: "config/NotFound", message: "No config file." });
 *
 * assertEquals(handledOr(notFound, 8080), 8080);
 * ```
 */
export function handledOr<T, R>(self: Issue<T, R>, fallback: R): R {
	return match(state(self))({
		Unhandled: () => fallback,
		Handled: (residue) => residue,
	});
}

/**
 * Returns the residue of a handled issue, or computes one from its value
 * while it is unhandled. The issue stays unhandled; to handle it, use
 * `handle` or `attempt`.
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 * @param self The issue to read
 * @param fallback Turns the value into a residue
 * @returns The residue, or `fallback`'s value
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { issue, handledOrElse } from "@sekhmet/issue/issue/mini";
 *
 * const notFound = issue<string, number>({ value: "dev.json", code: "config/NotFound", message: "No config file." });
 *
 * assertEquals(handledOrElse(notFound, (path) => (path === "dev.json" ? 3000 : 80)), 3000);
 * ```
 */
export function handledOrElse<T, R>(
	self: Issue<T, R>,
	fallback: (value: T) => R,
): R {
	return match(state(self))({
		Unhandled: fallback,
		Handled: (residue) => residue,
	});
}

/**
 * Returns the value of an unhandled issue, or panics with `message` once it
 * is handled, since handling drops the value.
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 * @param self The issue to unwrap
 * @param message The panic's message if the issue is handled
 * @returns The value
 * @throws {Panic} With `message`, and the issue as its cause, if it is handled
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { expectUnhandled, handle, issue } from "@sekhmet/issue/issue/mini";
 *
 * const notFound = issue<string, number>({ value: "app.json", code: "config/NotFound", message: "No config file." });
 * assertEquals(expectUnhandled(notFound, "the config must still be missing"), "app.json");
 *
 * handle(notFound, 8080);
 * assertThrows(() => expectUnhandled(notFound, "the config must still be missing"), Error, "the config must still be missing");
 * ```
 */
export function expectUnhandled<T, R>(self: Issue<T, R>, message: string): T {
	return match(state(self))({
		Unhandled: (held) => held,
		Handled: () => panic({ message, cause: self }),
	});
}

/**
 * Returns the value of an unhandled issue, or panics once it is handled.
 * Prefer {@linkcode expectUnhandled}, whose message says why it should still be
 * unhandled.
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 * @param self The issue to unwrap
 * @returns The value
 * @throws {Panic} "Issue unwrap failed!", with the issue as its cause, if it is handled
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { handle, issue, unwrapUnhandled } from "@sekhmet/issue/issue/mini";
 *
 * const notFound = issue<string, number>({ value: "app.json", code: "config/NotFound", message: "No config file." });
 * assertEquals(unwrapUnhandled(notFound), "app.json");
 *
 * handle(notFound, 8080);
 * assertThrows(() => unwrapUnhandled(notFound), Error, "Issue unwrap failed!");
 * ```
 */
export function unwrapUnhandled<T, R>(self: Issue<T, R>): T {
	return expectUnhandled(self, "Issue unwrap failed!");
}

/**
 * Returns the value of an unhandled issue, or `fallback` once it is
 * handled.
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 * @param self The issue to read
 * @param fallback The value to return once it is handled
 * @returns The value, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { handle, issue, unhandledOr } from "@sekhmet/issue/issue/mini";
 *
 * const notFound = issue<string, number>({ value: "dev.json", code: "config/NotFound", message: "No config file." });
 * handle(notFound, 8080);
 *
 * assertEquals(unhandledOr(notFound, "app.json"), "app.json");
 * ```
 */
export function unhandledOr<T, R>(self: Issue<T, R>, fallback: T): T {
	return match(state(self))({
		Unhandled: (held) => held,
		Handled: () => fallback,
	});
}

/**
 * Returns the value of an unhandled issue, or computes one from its residue
 * once it is handled.
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 * @param self The issue to read
 * @param fallback Turns the residue into a value
 * @returns The value, or `fallback`'s value
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { handle, issue, unhandledOrElse } from "@sekhmet/issue/issue/mini";
 *
 * const notFound = issue<string, number>({ value: "dev.json", code: "config/NotFound", message: "No config file." });
 * handle(notFound, 8080);
 *
 * assertEquals(unhandledOrElse(notFound, (port) => `port ${port}`), "port 8080");
 * ```
 */
export function unhandledOrElse<T, R>(
	self: Issue<T, R>,
	fallback: (residue: R) => T,
): T {
	return match(state(self))({
		Unhandled: (held) => held,
		Handled: fallback,
	});
}
