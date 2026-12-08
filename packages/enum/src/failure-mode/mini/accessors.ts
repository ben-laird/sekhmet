/**
 * Reading a failure mode's details as an `Option`: `failedOpen` and `failedClosed`.
 *
 * @module
 */

import { match } from "@/src/core/mini/exit.ts";
import { None, type Option, Some } from "@/src/option/mini/core.ts";
import type { FailureMode } from "./core.ts";

/**
 * The details of failing open, if the guard failed open.
 *
 * @template O The details of failing open
 * @template C The details of failing closed
 * @param self The failure mode to read
 * @returns `Some(details)` if `FailedOpen`, `None` if `FailedClosed`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { FailedClosed, FailedOpen, failedOpen } from "@sekhmet/enum/failure-mode/mini";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 *
 * assertEquals(unwrap(failedOpen(FailedOpen("stale cache"))), "stale cache");
 * assertEquals(isNone(failedOpen(FailedClosed(503))), true);
 * ```
 */
export function failedOpen<O, C>(self: FailureMode<O, C>): Option<O> {
	return match(self)({
		FailedOpen: (details) => Some(details),
		FailedClosed: () => None(),
	});
}

/**
 * The details of failing closed, if the guard failed closed.
 *
 * @template O The details of failing open
 * @template C The details of failing closed
 * @param self The failure mode to read
 * @returns `Some(details)` if `FailedClosed`, `None` if `FailedOpen`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { FailedClosed, FailedOpen, failedClosed } from "@sekhmet/enum/failure-mode/mini";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 *
 * assertEquals(unwrap(failedClosed(FailedClosed(503))), 503);
 * assertEquals(isNone(failedClosed(FailedOpen("stale cache"))), true);
 * ```
 */
export function failedClosed<O, C>(self: FailureMode<O, C>): Option<C> {
	return match(self)({
		FailedOpen: () => None(),
		FailedClosed: (details) => Some(details),
	});
}
