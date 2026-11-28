/**
 * Reading an acquisition's value as an `Option`: `acquired` and
 * `cancelled`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type { Permit } from "../../permit.ts";
import type { Acquisition } from "./core.ts";

/**
 * The permit, if the wait got one.
 *
 * @template C The cause the permit ends with
 * @template R The reason a cancelled wait carries
 * @param self The acquisition
 * @returns `Some(permit)` for `Acquired`, else `None`
 *
 * @example
 * ```ts
 * import { isNone } from "@sekhmet/enum/option/mini";
 * import { acquired, Cancelled } from "@sekhmet/sync/acquisition/mini";
 * import { assertEquals } from "@std/assert";
 *
 * assertEquals(isNone(acquired(Cancelled("timed out"))), true);
 * ```
 */
export function acquired<C, R>(self: Acquisition<C, R>): Option<Permit<C>> {
	return match(self)({
		Acquired: (permit) => Some(permit),
		Cancelled: () => None<Permit<C>>(),
	});
}

/**
 * The reason, if the wait was cancelled.
 *
 * @template C The cause a permit would end with
 * @template R The reason it carries
 * @param self The acquisition
 * @returns `Some(reason)` for `Cancelled`, else `None`
 *
 * @example
 * ```ts
 * import { unwrap } from "@sekhmet/enum/option/mini";
 * import { Cancelled, cancelled } from "@sekhmet/sync/acquisition/mini";
 * import { assertEquals } from "@std/assert";
 *
 * assertEquals(unwrap(cancelled(Cancelled("timed out"))), "timed out");
 * ```
 */
export function cancelled<C, R>(self: Acquisition<C, R>): Option<R> {
	return match(self)({
		Acquired: () => None<R>(),
		Cancelled: (reason) => Some(reason),
	});
}
