/**
 * Tree-shakable `FiberError`: how a fiber fails, `Failed(error)`,
 * `Cancelled()` or `Panicked(exception)`, and `FiberResult`, a completed
 * fiber's result; for method chaining, import `@sekhmet/effect/fiber-error`
 * instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Failed, isFailed } from "@sekhmet/effect/fiber-error/mini";
 *
 * const error: string = "not found";
 *
 * assertEquals(isFailed(Failed(error)), true);
 * ```
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./predicates.ts";
export * from "./unwrap.ts";
