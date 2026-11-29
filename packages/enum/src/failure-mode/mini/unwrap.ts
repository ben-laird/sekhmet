/**
 * Getting the details out of a failure mode: with a fallback (`openOr`,
 * `closedOr` and their `…Else` forms), or panicking on the other side
 * (`expectOpen`, `unwrapOpen`, `expectClosed`, `unwrapClosed`).
 *
 * The fallbacks are named as `Either`'s are (`leftOr`, `rightOr`), not
 * `unwrapOpenOr`: neither variant is the success, so neither side gets
 * `Option`'s or `Result`'s `unwrapOr` (owner, 2026-11-29).
 *
 * @module
 */

import { match, union } from "@/src/core/mini/exit.ts";
import { assertIsolated } from "@/src/core/mini/isolate.ts";
import type { FailureMode } from "./core.ts";

/**
 * The details of failing open, or `fallback`.
 *
 * @template O The details of failing open
 * @template C The details of failing closed
 * @param self The failure mode
 * @param fallback Returned when it failed closed
 * @returns The details, or the fallback
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { FailedClosed, FailedOpen, type FailureMode, openOr } from "@sekhmet/enum/failure-mode/mini";
 *
 * const blocked: FailureMode<string, number> = FailedClosed(503);
 * assertEquals(openOr(FailedOpen("cache"), "none"), "cache");
 * assertEquals(openOr(blocked, "none"), "none");
 * ```
 */
export function openOr<O, C>(self: FailureMode<O, C>, fallback: O): O {
	return match(self)({
		FailedOpen: (details) => details,
		FailedClosed: () => fallback,
	});
}

/**
 * The details of failing open, or what `fallback` makes of the details of
 * failing closed.
 *
 * @template O The details of failing open
 * @template C The details of failing closed
 * @param self The failure mode
 * @param fallback Called with the details when it failed closed
 * @returns The details, or the fallback's result
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { FailedClosed, type FailureMode, openOrElse } from "@sekhmet/enum/failure-mode/mini";
 *
 * const blocked: FailureMode<string, number> = FailedClosed(503);
 * assertEquals(openOrElse(blocked, (s) => `blocked ${s}`), "blocked 503");
 * ```
 */
export function openOrElse<O, C>(
	self: FailureMode<O, C>,
	fallback: (details: C) => O,
): O {
	return match(self)({
		FailedOpen: (details) => details,
		FailedClosed: fallback,
	});
}

/**
 * The details of failing closed, or `fallback`.
 *
 * @template O The details of failing open
 * @template C The details of failing closed
 * @param self The failure mode
 * @param fallback Returned when it failed open
 * @returns The details, or the fallback
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { closedOr, FailedOpen, type FailureMode } from "@sekhmet/enum/failure-mode/mini";
 *
 * const allowed: FailureMode<string, number> = FailedOpen("cache");
 * assertEquals(closedOr(allowed, 0), 0);
 * ```
 */
export function closedOr<O, C>(self: FailureMode<O, C>, fallback: C): C {
	return match(self)({
		FailedOpen: () => fallback,
		FailedClosed: (details) => details,
	});
}

/**
 * The details of failing closed, or what `fallback` makes of the details of
 * failing open.
 *
 * @template O The details of failing open
 * @template C The details of failing closed
 * @param self The failure mode
 * @param fallback Called with the details when it failed open
 * @returns The details, or the fallback's result
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { closedOrElse, FailedOpen, type FailureMode } from "@sekhmet/enum/failure-mode/mini";
 *
 * const allowed: FailureMode<string, number> = FailedOpen("cache");
 * assertEquals(closedOrElse(allowed, (s) => s.length), 5);
 * ```
 */
export function closedOrElse<O, C>(
	self: FailureMode<O, C>,
	fallback: (details: O) => C,
): C {
	return match(self)({
		FailedOpen: fallback,
		FailedClosed: (details) => details,
	});
}

/**
 * The details of failing open, or a panic with `message`.
 *
 * @template O The details of failing open
 * @template C The details of failing closed
 * @param self The failure mode
 * @param message The panic message if it failed closed
 * @returns The details
 * @throws Error with `message` if it failed closed
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { expectOpen, FailedClosed, FailedOpen } from "@sekhmet/enum/failure-mode/mini";
 *
 * assertEquals(expectOpen(FailedOpen("cache"), "should fail open"), "cache");
 * assertThrows(() => expectOpen(FailedClosed(503), "should fail open"), Error, "should fail open");
 * ```
 */
export function expectOpen<O, C>(self: FailureMode<O, C>, message: string): O {
	assertIsolated(self, "FailedOpen", message);

	return union(self);
}

/**
 * The details of failing open, or a panic.
 *
 * @template O The details of failing open
 * @template C The details of failing closed
 * @param self The failure mode
 * @returns The details
 * @throws Error if it failed closed
 *
 * @example
 * ```ts
 * import { assertThrows } from "@std/assert";
 * import { FailedClosed, unwrapOpen } from "@sekhmet/enum/failure-mode/mini";
 *
 * assertThrows(() => unwrapOpen(FailedClosed(503)), Error, "FailureMode unwrapOpen failed!");
 * ```
 */
export function unwrapOpen<O, C>(self: FailureMode<O, C>): O {
	return expectOpen(self, "FailureMode unwrapOpen failed!");
}

/**
 * The details of failing closed, or a panic with `message`.
 *
 * @template O The details of failing open
 * @template C The details of failing closed
 * @param self The failure mode
 * @param message The panic message if it failed open
 * @returns The details
 * @throws Error with `message` if it failed open
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { expectClosed, FailedClosed } from "@sekhmet/enum/failure-mode/mini";
 *
 * assertEquals(expectClosed(FailedClosed(503), "should fail closed"), 503);
 * ```
 */
export function expectClosed<O, C>(
	self: FailureMode<O, C>,
	message: string,
): C {
	assertIsolated(self, "FailedClosed", message);

	return union(self);
}

/**
 * The details of failing closed, or a panic.
 *
 * @template O The details of failing open
 * @template C The details of failing closed
 * @param self The failure mode
 * @returns The details
 * @throws Error if it failed open
 *
 * @example
 * ```ts
 * import { assertThrows } from "@std/assert";
 * import { FailedOpen, unwrapClosed } from "@sekhmet/enum/failure-mode/mini";
 *
 * assertThrows(() => unwrapClosed(FailedOpen("cache")), Error, "FailureMode unwrapClosed failed!");
 * ```
 */
export function unwrapClosed<O, C>(self: FailureMode<O, C>): C {
	return expectClosed(self, "FailureMode unwrapClosed failed!");
}
