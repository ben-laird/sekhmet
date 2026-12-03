/**
 * Getting the details out of a failure mode: with a fallback (`failedOpenOr`,
 * `failedClosedOr` and their `…Else` forms), or panicking on the other side
 * (`expectFailedOpen`, `unwrapFailedOpen`, `expectFailedClosed`,
 * `unwrapFailedClosed`).
 *
 * The fallbacks are named as `Either`'s are (`leftOr`, `rightOr`), not
 * `unwrapFailedOpenOr`: neither variant is the success, so neither side gets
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
 * import { FailedClosed, FailedOpen, type FailureMode, failedOpenOr } from "@sekhmet/enum/failure-mode/mini";
 *
 * const blocked: FailureMode<string, number> = FailedClosed(503);
 * assertEquals(failedOpenOr(FailedOpen("cache"), "none"), "cache");
 * assertEquals(failedOpenOr(blocked, "none"), "none");
 * ```
 */
export function failedOpenOr<O, C>(self: FailureMode<O, C>, fallback: O): O {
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
 * import { FailedClosed, type FailureMode, failedOpenOrElse } from "@sekhmet/enum/failure-mode/mini";
 *
 * const blocked: FailureMode<string, number> = FailedClosed(503);
 * assertEquals(failedOpenOrElse(blocked, (s) => `blocked ${s}`), "blocked 503");
 * ```
 */
export function failedOpenOrElse<O, C>(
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
 * import { failedClosedOr, FailedOpen, type FailureMode } from "@sekhmet/enum/failure-mode/mini";
 *
 * const allowed: FailureMode<string, number> = FailedOpen("cache");
 * assertEquals(failedClosedOr(allowed, 0), 0);
 * ```
 */
export function failedClosedOr<O, C>(self: FailureMode<O, C>, fallback: C): C {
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
 * import { failedClosedOrElse, FailedOpen, type FailureMode } from "@sekhmet/enum/failure-mode/mini";
 *
 * const allowed: FailureMode<string, number> = FailedOpen("cache");
 * assertEquals(failedClosedOrElse(allowed, (s) => s.length), 5);
 * ```
 */
export function failedClosedOrElse<O, C>(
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
 * @throws {Panic} with `message`, and an `enum/UnexpectedVariant` issue as its cause, if it failed closed
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { expectFailedOpen, FailedClosed, FailedOpen } from "@sekhmet/enum/failure-mode/mini";
 *
 * assertEquals(expectFailedOpen(FailedOpen("cache"), "should fail open"), "cache");
 * assertThrows(() => expectFailedOpen(FailedClosed(503), "should fail open"), Panic, "should fail open");
 * ```
 */
export function expectFailedOpen<O, C>(
	self: FailureMode<O, C>,
	message: string,
): O {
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
 * @throws {Panic} with an `enum/UnexpectedVariant` issue as its cause if it failed closed
 *
 * @example
 * ```ts
 * import { assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { FailedClosed, unwrapFailedOpen } from "@sekhmet/enum/failure-mode/mini";
 *
 * assertThrows(() => unwrapFailedOpen(FailedClosed(503)), Panic, "FailureMode unwrapFailedOpen failed!");
 * ```
 */
export function unwrapFailedOpen<O, C>(self: FailureMode<O, C>): O {
	return expectFailedOpen(self, "FailureMode unwrapFailedOpen failed!");
}

/**
 * The details of failing closed, or a panic with `message`.
 *
 * @template O The details of failing open
 * @template C The details of failing closed
 * @param self The failure mode
 * @param message The panic message if it failed open
 * @returns The details
 * @throws {Panic} with `message`, and an `enum/UnexpectedVariant` issue as its cause, if it failed open
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { expectFailedClosed, FailedClosed } from "@sekhmet/enum/failure-mode/mini";
 *
 * assertEquals(expectFailedClosed(FailedClosed(503), "should fail closed"), 503);
 * ```
 */
export function expectFailedClosed<O, C>(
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
 * @throws {Panic} with an `enum/UnexpectedVariant` issue as its cause if it failed open
 *
 * @example
 * ```ts
 * import { assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { FailedOpen, unwrapFailedClosed } from "@sekhmet/enum/failure-mode/mini";
 *
 * assertThrows(() => unwrapFailedClosed(FailedOpen("cache")), Panic, "FailureMode unwrapFailedClosed failed!");
 * ```
 */
export function unwrapFailedClosed<O, C>(self: FailureMode<O, C>): C {
	return expectFailedClosed(self, "FailureMode unwrapFailedClosed failed!");
}
