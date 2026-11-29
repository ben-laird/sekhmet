/**
 * Testing a guard error: `isFailed` and `isBlocked`, each with an `…And`
 * form that also tests the value it holds.
 *
 * @module
 */

import {
	type Enum,
	type Isolate,
	isolate,
	isolateAnd,
} from "@sekhmet/enum/core/mini";
import type { GuardError, GuardErrorVariants } from "./core.ts";

/**
 * Checks whether a guarded call ran and its recovery failed.
 *
 * Narrows the variant, so the error can be read directly, and the details
 * type to `never`.
 *
 * @template E The guarded recovery's error
 * @template C The details of blocking
 * @param self The guard error to check
 * @returns Whether it is `Failed`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Blocked, Failed, isFailed } from "@sekhmet/breaker/guard-error/mini";
 *
 * assertEquals(isFailed(Failed("timeout")), true);
 * assertEquals(isFailed(Blocked("open")), false);
 * ```
 */
export function isFailed<E, C>(
	self: GuardError<E, C>,
): self is Enum<Isolate<GuardErrorVariants<E, C>, "Failed">> &
	GuardError<E, never> {
	return isolate(self, "Failed");
}

/**
 * Checks whether a guarded call ran and its recovery failed, with an error
 * that satisfies a predicate (which may be a type guard).
 *
 * On a guard error already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant and the type parameters, as the guard below does.
 *
 * @template E The guarded recovery's error
 * @template C The details of blocking
 * @param self The guard error to check
 * @param predicate Tests the error
 * @returns Whether it is `Failed` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Failed, isFailedAnd } from "@sekhmet/breaker/guard-error/mini";
 *
 * assertEquals(isFailedAnd(Failed("timeout"), (error) => error === "timeout"), true);
 * ```
 */
export function isFailedAnd<E, C>(
	self: Enum<Isolate<GuardErrorVariants<E, C>, "Failed">> & GuardError<E, C>,
	predicate: (error: E) => boolean,
): boolean;
/**
 * Checks whether a guard error is `Failed`, with an error that satisfies a
 * predicate (which may be a type guard), narrowing the variant and the type
 * parameters when it is: the form for a guard error not yet narrowed to
 * `Failed`.
 *
 * @template E The guarded recovery's error
 * @template C The details of blocking
 * @template F The error type a type-guard predicate guards
 * @param self The guard error to check
 * @param predicate Tests the error
 * @returns Whether it is `Failed` and the predicate holds
 */
export function isFailedAnd<E, C, F extends E>(
	self: GuardError<E, C>,
	predicate: ((error: E) => error is F) | ((error: E) => boolean),
): self is Enum<Isolate<GuardErrorVariants<F, C>, "Failed">> &
	GuardError<F, never>;
export function isFailedAnd<E, C, F extends E>(
	self: GuardError<E, C>,
	predicate: ((error: E) => error is F) | ((error: E) => boolean),
): boolean {
	return isolateAnd(self, "Failed", predicate);
}

/**
 * Checks whether the breaker turned a guarded call away and the policy
 * blocked it.
 *
 * Narrows the variant, so the details can be read directly, and the error
 * type to `never`.
 *
 * @template E The guarded recovery's error
 * @template C The details of blocking
 * @param self The guard error to check
 * @returns Whether it is `Blocked`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Blocked, Failed, isBlocked } from "@sekhmet/breaker/guard-error/mini";
 *
 * assertEquals(isBlocked(Blocked("open")), true);
 * assertEquals(isBlocked(Failed("timeout")), false);
 * ```
 */
export function isBlocked<E, C>(
	self: GuardError<E, C>,
): self is Enum<Isolate<GuardErrorVariants<E, C>, "Blocked">> &
	GuardError<never, C> {
	return isolate(self, "Blocked");
}

/**
 * Checks whether the breaker turned a guarded call away and the policy
 * blocked it, with details that satisfy a predicate (which may be a type
 * guard).
 *
 * On a guard error already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant and the type parameters, as the guard below does.
 *
 * @template E The guarded recovery's error
 * @template C The details of blocking
 * @param self The guard error to check
 * @param predicate Tests the details
 * @returns Whether it is `Blocked` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Blocked, isBlockedAnd } from "@sekhmet/breaker/guard-error/mini";
 *
 * assertEquals(isBlockedAnd(Blocked("open"), (details) => details === "open"), true);
 * ```
 */
export function isBlockedAnd<E, C>(
	self: Enum<Isolate<GuardErrorVariants<E, C>, "Blocked">> & GuardError<E, C>,
	predicate: (details: C) => boolean,
): boolean;
/**
 * Checks whether a guard error is `Blocked`, with details that satisfy a
 * predicate (which may be a type guard), narrowing the variant and the type
 * parameters when it is: the form for a guard error not yet narrowed to
 * `Blocked`.
 *
 * @template E The guarded recovery's error
 * @template C The details of blocking
 * @template D The details type a type-guard predicate guards
 * @param self The guard error to check
 * @param predicate Tests the details
 * @returns Whether it is `Blocked` and the predicate holds
 */
export function isBlockedAnd<E, C, D extends C>(
	self: GuardError<E, C>,
	predicate: ((details: C) => details is D) | ((details: C) => boolean),
): self is Enum<Isolate<GuardErrorVariants<E, D>, "Blocked">> &
	GuardError<never, D>;
export function isBlockedAnd<E, C, D extends C>(
	self: GuardError<E, C>,
	predicate: ((details: C) => details is D) | ((details: C) => boolean),
): boolean {
	return isolateAnd(self, "Blocked", predicate);
}
