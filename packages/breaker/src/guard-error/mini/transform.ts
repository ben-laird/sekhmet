/**
 * Transforming a guard error: `mapFailed` maps the recovery's error and
 * `mapBlocked` maps the details of blocking, each leaving the other
 * variant as it was.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { Blocked, Failed, type GuardError } from "./core.ts";

/**
 * Maps the error of a `Failed` guard error, leaving a `Blocked` one as it
 * was.
 *
 * @template E The guarded recovery's error
 * @template C The details of blocking
 * @template F The mapped error
 * @param self The guard error to map
 * @param mapping Turns the error into another
 * @returns A guard error holding the mapped error, or the same details
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { union } from "@sekhmet/enum/core/mini";
 * import { Failed, mapFailed } from "@sekhmet/breaker/guard-error/mini";
 *
 * assertEquals(union(mapFailed(Failed("timeout"), (error) => error.length)), 7);
 * ```
 */
export function mapFailed<E, C, F>(
	self: GuardError<E, C>,
	mapping: (error: E) => F,
): GuardError<F, C> {
	return match(self)({
		Failed: (error) => Failed<F, C>(mapping(error)),
		Blocked: (details) => Blocked<F, C>(details),
	});
}

/**
 * Maps the details of a `Blocked` guard error, leaving a `Failed` one as it
 * was.
 *
 * @template E The guarded recovery's error
 * @template C The details of blocking
 * @template D The mapped details
 * @param self The guard error to map
 * @param mapping Turns the details into others
 * @returns A guard error holding the mapped details, or the same error
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { union } from "@sekhmet/enum/core/mini";
 * import { Blocked, mapBlocked } from "@sekhmet/breaker/guard-error/mini";
 *
 * assertEquals(union(mapBlocked(Blocked("open"), (details) => `breaker ${details}`)), "breaker open");
 * ```
 */
export function mapBlocked<E, C, D>(
	self: GuardError<E, C>,
	mapping: (details: C) => D,
): GuardError<E, D> {
	return match(self)({
		Failed: (error) => Failed<E, D>(error),
		Blocked: (details) => Blocked<E, D>(mapping(details)),
	});
}
