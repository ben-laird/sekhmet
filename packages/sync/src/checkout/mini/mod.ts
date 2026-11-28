/**
 * Tree-shakable `Checkout`: how a pool checkout settled,
 * `CheckedOut(guard)`, `Cancelled(reason)`, `Refused(cause)` or
 * `Panicked(payload)`. Every operation is a free function taking the
 * checkout first; for method chaining, import `@sekhmet/sync/checkout`
 * instead.
 *
 * @example
 * ```ts
 * import { unwrapOr } from "@sekhmet/enum/option/mini";
 * import { isCheckedOut, Refused, refused } from "@sekhmet/sync/checkout/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const settled = Refused("shutdown");
 * assertEquals(isCheckedOut(settled), false);
 * assertEquals(unwrapOr(refused(settled), "open"), "shutdown");
 * ```
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./predicates.ts";
export * from "./unwrap.ts";
