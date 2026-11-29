/**
 * Reading a failure mode's details as an `Option`: `open` and `closed`.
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
 * import { FailedClosed, FailedOpen, open } from "@sekhmet/enum/failure-mode/mini";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 *
 * assertEquals(unwrap(open(FailedOpen("stale cache"))), "stale cache");
 * assertEquals(isNone(open(FailedClosed(503))), true);
 * ```
 */
export function open<O, C>(self: FailureMode<O, C>): Option<O> {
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
 * import { closed, FailedClosed, FailedOpen } from "@sekhmet/enum/failure-mode/mini";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 *
 * assertEquals(unwrap(closed(FailedClosed(503))), 503);
 * assertEquals(isNone(closed(FailedOpen("stale cache"))), true);
 * ```
 */
export function closed<O, C>(self: FailureMode<O, C>): Option<C> {
	return match(self)({
		FailedOpen: () => None(),
		FailedClosed: (details) => Some(details),
	});
}
