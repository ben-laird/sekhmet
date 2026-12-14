/**
 * Testing a rollback reason: `isAborted`, `isAbortedAnd`, `isPanicked` and
 * `isPanickedAnd`.
 *
 * @module
 */

import {
	type Enum,
	type Isolate,
	isolate,
	isolateAnd,
} from "@sekhmet/enum/core/mini";
import type { RollbackReason, RollbackReasonVariants } from "./core.ts";

/**
 * Checks whether the body returned `Err`.
 *
 * @param self The reason to check
 * @returns Whether it is `Aborted`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Aborted, isAborted, Panicked } from "@sekhmet/seshat/rollback-reason/mini";
 *
 * assertEquals(isAborted(Aborted("overdrawn")), true);
 * assertEquals(isAborted(Panicked("boom")), false);
 * ```
 */
export function isAborted(
	self: RollbackReason,
): self is Enum<Isolate<RollbackReasonVariants, "Aborted">> & RollbackReason {
	return isolate(self, "Aborted");
}

/**
 * Checks whether the body returned `Err`, and its error satisfies a
 * predicate.
 *
 * @param self The reason to check
 * @param predicate Tests the error
 * @returns Whether it is `Aborted` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Aborted, isAbortedAnd } from "@sekhmet/seshat/rollback-reason/mini";
 *
 * assertEquals(isAbortedAnd(Aborted("overdrawn"), (err) => err === "overdrawn"), true);
 * assertEquals(isAbortedAnd(Aborted("late"), (err) => err === "overdrawn"), false);
 * ```
 */
export function isAbortedAnd(
	self: RollbackReason,
	predicate: (err: unknown) => boolean,
): self is Enum<Isolate<RollbackReasonVariants, "Aborted">> & RollbackReason {
	return isolateAnd(self, "Aborted", predicate);
}

/**
 * Checks whether the body panicked.
 *
 * @param self The reason to check
 * @returns Whether it is `Panicked`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Aborted, isPanicked, Panicked } from "@sekhmet/seshat/rollback-reason/mini";
 *
 * assertEquals(isPanicked(Panicked("boom")), true);
 * assertEquals(isPanicked(Aborted("overdrawn")), false);
 * ```
 */
export function isPanicked(
	self: RollbackReason,
): self is Enum<Isolate<RollbackReasonVariants, "Panicked">> & RollbackReason {
	return isolate(self, "Panicked");
}

/**
 * Checks whether the body panicked, and the payload satisfies a predicate.
 *
 * @param self The reason to check
 * @param predicate Tests the payload
 * @returns Whether it is `Panicked` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isPanickedAnd, Panicked } from "@sekhmet/seshat/rollback-reason/mini";
 *
 * assertEquals(isPanickedAnd(Panicked("boom"), (payload) => payload === "boom"), true);
 * assertEquals(isPanickedAnd(Panicked("fizz"), (payload) => payload === "boom"), false);
 * ```
 */
export function isPanickedAnd(
	self: RollbackReason,
	predicate: (payload: unknown) => boolean,
): self is Enum<Isolate<RollbackReasonVariants, "Panicked">> & RollbackReason {
	return isolateAnd(self, "Panicked", predicate);
}
