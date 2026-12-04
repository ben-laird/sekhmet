/**
 * Getting a value out of a GuardError: for `Failed`, `Blocked`, `expect…` and
 * `unwrap…` return what it holds and panic otherwise, and `unwrap…Or` and
 * `unwrap…OrElse` take a fallback.
 *
 * @module
 */

import { assertIsolated, match, union } from "@sekhmet/enum/core/mini";
import type { GuardError } from "./core.ts";

/**
 * Returns the error of `Failed`, or panics with `message` otherwise.
 *
 * @template E The guarded recovery's error
 * @template C The details of blocking
 * @param self The value to unwrap
 * @param message The panic's message if it is not `Failed`
 * @returns The error
 * @throws {Panic} with `message`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Blocked, expectFailed, Failed, type GuardError } from "@sekhmet/breaker/guard-error/mini";
 *
 * const failed: GuardError<string, string> = Failed("timeout");
 * const blocked: GuardError<string, string> = Blocked("open");
 *
 * assertEquals(expectFailed(failed, "must be Failed"), "timeout");
 * assertThrows(() => expectFailed(blocked, "must be Failed"), Panic, "must be Failed");
 * ```
 */
export function expectFailed<E, C>(self: GuardError<E, C>, message: string): E {
	assertIsolated(self, "Failed", message);

	return union(self);
}

/**
 * Returns the error of `Failed`, or panics otherwise. Prefer
 * {@linkcode expectFailed}, whose message says why it should be `Failed`.
 *
 * @template E The guarded recovery's error
 * @template C The details of blocking
 * @param self The value to unwrap
 * @returns The error
 * @throws {Panic} with message "GuardError unwrapFailed failed!", and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Blocked, Failed, type GuardError, unwrapFailed } from "@sekhmet/breaker/guard-error/mini";
 *
 * const failed: GuardError<string, string> = Failed("timeout");
 * const blocked: GuardError<string, string> = Blocked("open");
 *
 * assertEquals(unwrapFailed(failed), "timeout");
 * assertThrows(() => unwrapFailed(blocked), Panic, "GuardError unwrapFailed failed!");
 * ```
 */
export function unwrapFailed<E, C>(self: GuardError<E, C>): E {
	return expectFailed(self, "GuardError unwrapFailed failed!");
}

/**
 * Returns the error of `Failed`, or `fallback` otherwise.
 *
 * @template E The guarded recovery's error
 * @template C The details of blocking
 * @param self The value to unwrap
 * @param fallback The error to return if it is not `Failed`
 * @returns The error, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Blocked, Failed, type GuardError, unwrapFailedOr } from "@sekhmet/breaker/guard-error/mini";
 *
 * const failed: GuardError<string, string> = Failed("timeout");
 * const blocked: GuardError<string, string> = Blocked("open");
 *
 * assertEquals(unwrapFailedOr(failed, "none"), "timeout");
 * assertEquals(unwrapFailedOr(blocked, "none"), "none");
 * ```
 */
export function unwrapFailedOr<E, C>(self: GuardError<E, C>, fallback: E): E {
	return match(self)({
		Failed: (value) => value,
		Blocked: () => fallback,
	});
}

/**
 * Returns the error of `Failed`, or computes one from the value
 * otherwise.
 *
 * @template E The guarded recovery's error
 * @template C The details of blocking
 * @param self The value to unwrap
 * @param fallback Computes the error from the value, if it is not `Failed`
 * @returns The error, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Blocked, Failed, type GuardError, unwrapFailedOrElse } from "@sekhmet/breaker/guard-error/mini";
 *
 * const failed: GuardError<string, string> = Failed("timeout");
 * const blocked: GuardError<string, string> = Blocked("open");
 *
 * assertEquals(unwrapFailedOrElse(blocked, () => ("none")), "none");
 * ```
 */
export function unwrapFailedOrElse<E, C>(
	self: GuardError<E, C>,
	fallback: (other: GuardError<E, C>) => E,
): E {
	return match(self)({
		Failed: (value) => value,
		Blocked: () => fallback(self),
	});
}

/**
 * Returns the details of `Blocked`, or panics with `message` otherwise.
 *
 * @template E The guarded recovery's error
 * @template C The details of blocking
 * @param self The value to unwrap
 * @param message The panic's message if it is not `Blocked`
 * @returns The details
 * @throws {Panic} with `message`, and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Blocked, expectBlocked, Failed, type GuardError } from "@sekhmet/breaker/guard-error/mini";
 *
 * const failed: GuardError<string, string> = Failed("timeout");
 * const blocked: GuardError<string, string> = Blocked("open");
 *
 * assertEquals(expectBlocked(blocked, "must be Blocked"), "open");
 * assertThrows(() => expectBlocked(failed, "must be Blocked"), Panic, "must be Blocked");
 * ```
 */
export function expectBlocked<E, C>(
	self: GuardError<E, C>,
	message: string,
): C {
	assertIsolated(self, "Blocked", message);

	return union(self);
}

/**
 * Returns the details of `Blocked`, or panics otherwise. Prefer
 * {@linkcode expectBlocked}, whose message says why it should be `Blocked`.
 *
 * @template E The guarded recovery's error
 * @template C The details of blocking
 * @param self The value to unwrap
 * @returns The details
 * @throws {Panic} with message "GuardError unwrapBlocked failed!", and an `enum/UnexpectedVariant` issue as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Blocked, Failed, type GuardError, unwrapBlocked } from "@sekhmet/breaker/guard-error/mini";
 *
 * const failed: GuardError<string, string> = Failed("timeout");
 * const blocked: GuardError<string, string> = Blocked("open");
 *
 * assertEquals(unwrapBlocked(blocked), "open");
 * assertThrows(() => unwrapBlocked(failed), Panic, "GuardError unwrapBlocked failed!");
 * ```
 */
export function unwrapBlocked<E, C>(self: GuardError<E, C>): C {
	return expectBlocked(self, "GuardError unwrapBlocked failed!");
}

/**
 * Returns the details of `Blocked`, or `fallback` otherwise.
 *
 * @template E The guarded recovery's error
 * @template C The details of blocking
 * @param self The value to unwrap
 * @param fallback The details to return if it is not `Blocked`
 * @returns The details, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Blocked, Failed, type GuardError, unwrapBlockedOr } from "@sekhmet/breaker/guard-error/mini";
 *
 * const failed: GuardError<string, string> = Failed("timeout");
 * const blocked: GuardError<string, string> = Blocked("open");
 *
 * assertEquals(unwrapBlockedOr(blocked, "none"), "open");
 * assertEquals(unwrapBlockedOr(failed, "none"), "none");
 * ```
 */
export function unwrapBlockedOr<E, C>(self: GuardError<E, C>, fallback: C): C {
	return match(self)({
		Failed: () => fallback,
		Blocked: (value) => value,
	});
}

/**
 * Returns the details of `Blocked`, or computes one from the value
 * otherwise.
 *
 * @template E The guarded recovery's error
 * @template C The details of blocking
 * @param self The value to unwrap
 * @param fallback Computes the details from the value, if it is not `Blocked`
 * @returns The details, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Blocked, Failed, type GuardError, unwrapBlockedOrElse } from "@sekhmet/breaker/guard-error/mini";
 *
 * const failed: GuardError<string, string> = Failed("timeout");
 * const blocked: GuardError<string, string> = Blocked("open");
 *
 * assertEquals(unwrapBlockedOrElse(failed, () => ("none")), "none");
 * ```
 */
export function unwrapBlockedOrElse<E, C>(
	self: GuardError<E, C>,
	fallback: (other: GuardError<E, C>) => C,
): C {
	return match(self)({
		Failed: () => fallback(self),
		Blocked: (value) => value,
	});
}
