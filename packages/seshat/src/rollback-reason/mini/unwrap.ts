/**
 * Taking what a rollback reason holds, or panicking: `expectAborted`,
 * `unwrapAborted`, `expectPanicked` and `unwrapPanicked`.
 *
 * @module
 */

import { assertIsolated, union } from "@sekhmet/enum/core/mini";
import type { RollbackReason } from "./core.ts";

/**
 * Takes the error of a body that returned `Err`, or panics with `message`.
 *
 * @param self The reason
 * @param message The panic's message when it is not `Aborted`
 * @returns The error
 * @throws {Panic} `enum/UnexpectedVariant` when it is `Panicked`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Aborted, expectAborted } from "@sekhmet/seshat/rollback-reason/mini";
 *
 * assertEquals(expectAborted(Aborted("overdrawn"), "an abort"), "overdrawn");
 * ```
 */
export function expectAborted(self: RollbackReason, message: string): unknown {
	assertIsolated(self, "Aborted", message);
	return union(self);
}

/**
 * Takes the error of a body that returned `Err`, or panics.
 *
 * @param self The reason
 * @returns The error
 * @throws {Panic} `enum/UnexpectedVariant` when it is `Panicked`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Aborted, unwrapAborted } from "@sekhmet/seshat/rollback-reason/mini";
 *
 * assertEquals(unwrapAborted(Aborted("overdrawn")), "overdrawn");
 * ```
 */
export function unwrapAborted(self: RollbackReason): unknown {
	return expectAborted(self, "RollbackReason unwrapAborted failed!");
}

/**
 * Takes the payload of a body that panicked, or panics with `message`.
 *
 * @param self The reason
 * @param message The panic's message when it is not `Panicked`
 * @returns The payload
 * @throws {Panic} `enum/UnexpectedVariant` when it is `Aborted`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { expectPanicked, Panicked } from "@sekhmet/seshat/rollback-reason/mini";
 *
 * assertEquals(expectPanicked(Panicked("boom"), "a panic"), "boom");
 * ```
 */
export function expectPanicked(self: RollbackReason, message: string): unknown {
	assertIsolated(self, "Panicked", message);
	return union(self);
}

/**
 * Takes the payload of a body that panicked, or panics.
 *
 * @param self The reason
 * @returns The payload
 * @throws {Panic} `enum/UnexpectedVariant` when it is `Aborted`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Panicked, unwrapPanicked } from "@sekhmet/seshat/rollback-reason/mini";
 *
 * assertEquals(unwrapPanicked(Panicked("boom")), "boom");
 * ```
 */
export function unwrapPanicked(self: RollbackReason): unknown {
	return expectPanicked(self, "RollbackReason unwrapPanicked failed!");
}
