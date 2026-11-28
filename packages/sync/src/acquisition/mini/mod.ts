/**
 * Tree-shakable `Acquisition`: how a semaphore wait settled,
 * `Acquired(permit)` or `Cancelled(reason)`. Every operation is a free
 * function taking the acquisition first; for method chaining, import
 * `@sekhmet/sync/acquisition` instead.
 *
 * @example
 * ```ts
 * import { unwrapOr } from "@sekhmet/enum/option/mini";
 * import { Cancelled, cancelled, isAcquired } from "@sekhmet/sync/acquisition/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const settled = Cancelled("timed out");
 * assertEquals(isAcquired(settled), false);
 * assertEquals(unwrapOr(cancelled(settled), "none"), "timed out");
 * ```
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./predicates.ts";
export * from "./unwrap.ts";
