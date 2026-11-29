/**
 * Tree-shakable `ListError`: why a list did not take a value, either
 * `OutOfBounds({ index, len, value })` or `Full({ len, value })`, with the
 * value handed back. Every operation is a free function taking the error
 * first; for method chaining, import `@sekhmet/collections/list-error`
 * instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isOutOfBounds, OutOfBounds, rejectedValue } from "@sekhmet/collections/list-error/mini";
 *
 * const error = OutOfBounds({ index: 9, len: 3, value: "late" });
 *
 * assertEquals(isOutOfBounds(error), true);
 * assertEquals(rejectedValue(error), "late");
 * ```
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./predicates.ts";
export * from "./unwrap.ts";
