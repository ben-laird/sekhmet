/**
 * The `RollbackReason` class and its `Aborted` and `Panicked` constructors.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini";

/**
 * The variant types for a RollbackReason:
 * - `Aborted`: the body returned `Err`, holding its error;
 * - `Panicked`: the body threw (or returned a thenable), holding the payload.
 */
type Variants = Split<{
	Aborted: [err: unknown];
	Panicked: [payload: unknown];
}>;

export type { Variants as RollbackReasonVariants };

/**
 * Why a transaction rolled back: its body returned `Err` (`Aborted(err)`),
 * or it panicked (`Panicked(payload)`; an async body counts, with the
 * `seshat/AsyncBody` panic as its payload). A `seshat/RollbackFailed`
 * panic's info holds one, so whoever reads it knows what the failed
 * rollback was undoing.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { Aborted, Panicked, type RollbackReason } from "@sekhmet/seshat/rollback-reason/mini";
 *
 * const describe = (reason: RollbackReason): string => {
 * 	return match(reason)({
 * 		Aborted: (err) => `aborted: ${String(err)}`,
 * 		Panicked: () => "panicked",
 * 	});
 * };
 *
 * assertEquals(describe(Aborted("overdrawn")), "aborted: overdrawn");
 * assertEquals(describe(Panicked(new Error("boom"))), "panicked");
 * ```
 */
export class RollbackReason extends Enum<Variants> {}

/**
 * Constructs the reason of a body that returned `Err` (the `Aborted`
 * variant).
 *
 * @param err The body's error
 * @returns An `Aborted` reason
 *
 * @example
 * ```ts
 * import { Aborted, type RollbackReason } from "@sekhmet/seshat/rollback-reason/mini";
 *
 * const reason: RollbackReason = Aborted("overdrawn");
 * ```
 */
export function Aborted(err: unknown): RollbackReason {
	return new RollbackReason("Aborted", err);
}

/**
 * Constructs the reason of a body that panicked (the `Panicked` variant).
 *
 * @param payload What the body threw
 * @returns A `Panicked` reason
 *
 * @example
 * ```ts
 * import { Panicked, type RollbackReason } from "@sekhmet/seshat/rollback-reason/mini";
 *
 * const reason: RollbackReason = Panicked(new Error("boom"));
 * ```
 */
export function Panicked(payload: unknown): RollbackReason {
	return new RollbackReason("Panicked", payload);
}
