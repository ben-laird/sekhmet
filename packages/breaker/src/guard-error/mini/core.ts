/**
 * The {@linkcode GuardError} class and its `Failed` and `Blocked`
 * constructors.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini";

/**
 * The variants of a {@linkcode GuardError}, for type-level work on them.
 *
 * @template E The guarded recovery's error
 * @template C The details of blocking
 */
type Variants<E, C> = Split<{
	/** The call ran, and its recovery failed with this error. */
	Failed: [error: E];
	/** The breaker turned the call away, and the policy blocked it. */
	Blocked: [details: C];
}>;

export type { Variants as GuardErrorVariants };

/**
 * How a guarded recovery failed: `Failed(error)` when the call ran and its
 * recovery failed, `Blocked(details)` when the breaker turned it away and
 * the open-state policy failed closed.
 *
 * A guard error is a plain value, so it is covariant in both type
 * parameters.
 *
 * @template E The guarded recovery's error
 * @template C The details of blocking
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { Failed, type GuardError } from "@sekhmet/breaker/guard-error/mini";
 *
 * const error: GuardError<string, string> = Failed("timeout");
 * const line = match(error)({
 * 	Failed: (cause) => `failed: ${cause}`,
 * 	Blocked: (details) => `blocked: ${details}`,
 * });
 *
 * assertEquals(line, "failed: timeout");
 * ```
 */
export class GuardError<out E, out C> extends Enum<Variants<E, C>> {}

/**
 * A guarded call that ran, and whose recovery failed with `error`.
 *
 * @template E The guarded recovery's error
 * @template C The details of blocking, of the guard error it stands in for
 * @param error The recovery's error
 * @returns The `Failed` guard error
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Failed, isFailed } from "@sekhmet/breaker/guard-error/mini";
 *
 * assertEquals(isFailed(Failed("timeout")), true);
 * ```
 */
export function Failed<E, C = never>(error: E): GuardError<E, C> {
	return new GuardError<E, C>("Failed", error);
}

/**
 * A guarded call the breaker turned away, and the open-state policy
 * blocked, with `details`.
 *
 * @template E The guarded recovery's error, of the guard error it stands in for
 * @template C The details of blocking
 * @param details Why the policy blocked the call
 * @returns The `Blocked` guard error
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Blocked, isBlocked } from "@sekhmet/breaker/guard-error/mini";
 *
 * assertEquals(isBlocked(Blocked("open")), true);
 * ```
 */
export function Blocked<E = never, C = unknown>(details: C): GuardError<E, C> {
	return new GuardError<E, C>("Blocked", details);
}
