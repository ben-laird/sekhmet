/**
 * Reading a GuardError as an `Option`: `failed`, `blocked`, each named after its variant.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type { GuardError } from "./core.ts";

/**
 * The recovery's error, if the call ran and failed: `Some` of its error for `Failed`, else `None`.
 *
 * @template E The guarded recovery's error
 * @template C The details of blocking
 * @param self The value to read
 * @returns `Some(error)` for `Failed`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Blocked, Failed, failed, type GuardError } from "@sekhmet/breaker/guard-error/mini";
 *
 * const timedOut: GuardError<string, string> = Failed("timeout");
 * const turnedAway: GuardError<string, string> = Blocked("open");
 *
 * assertEquals(unwrap(failed(timedOut)), "timeout");
 * assertEquals(isNone(failed(turnedAway)), true);
 * ```
 */
export function failed<E, C>(self: GuardError<E, C>): Option<E> {
	return match(self)({
		Failed: (value) => Some(value),
		Blocked: () => None<E>(),
	});
}

/**
 * Why the policy blocked the call, if it did: `Some` of its details for `Blocked`, else `None`.
 *
 * @template E The guarded recovery's error
 * @template C The details of blocking
 * @param self The value to read
 * @returns `Some(details)` for `Blocked`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Blocked, blocked, Failed, type GuardError } from "@sekhmet/breaker/guard-error/mini";
 *
 * const timedOut: GuardError<string, string> = Failed("timeout");
 * const turnedAway: GuardError<string, string> = Blocked("open");
 *
 * assertEquals(unwrap(blocked(turnedAway)), "open");
 * assertEquals(isNone(blocked(timedOut)), true);
 * ```
 */
export function blocked<E, C>(self: GuardError<E, C>): Option<C> {
	return match(self)({
		Failed: () => None<C>(),
		Blocked: (value) => Some(value),
	});
}
