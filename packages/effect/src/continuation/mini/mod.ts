/**
 * Tree-shakable `Continuation`: one step of an effect's computation,
 * `Ready(value)`, `Async(fn)`, `Deferred(fn)` or `Chained(steps)`, and the
 * function types the last three hold; for method chaining, import `@sekhmet/effect/continuation`
 * instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isReady, Ready } from "@sekhmet/effect/continuation/mini";
 *
 * const value: number = 42;
 *
 * assertEquals(isReady(Ready(value)), true);
 * ```
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./predicates.ts";
export * from "./unwrap.ts";
