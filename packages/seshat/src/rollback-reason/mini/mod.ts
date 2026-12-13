/**
 * Tree-shakable `RollbackReason`: why a transaction rolled back, `Aborted`
 * (its body returned `Err`) or `Panicked` (it threw); for method chaining,
 * import `@sekhmet/seshat/rollback-reason` instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Aborted, aborted, panicked } from "@sekhmet/seshat/rollback-reason/mini";
 *
 * assertEquals(unwrap(aborted(Aborted("overdrawn"))), "overdrawn");
 * assertEquals(isNone(panicked(Aborted("overdrawn"))), true);
 * ```
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./predicates.ts";
export * from "./unwrap.ts";
