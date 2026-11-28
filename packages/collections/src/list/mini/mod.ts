/**
 * Tree-shakable `List`: a mutable sequence whose reads return an `Option`
 * and whose fallible writes return a `Result`. Every operation is a free
 * function taking the list first; for method chaining, import
 * `@sekhmet/collections/list` instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { unwrap } from "@sekhmet/enum/option/mini";
 * import { fromArray, last, pop, push } from "@sekhmet/collections/list/mini";
 *
 * const stack = fromArray([1, 2]);
 * push(stack, 3);
 *
 * assertEquals(unwrap(pop(stack)), 3);
 * assertEquals(unwrap(last(stack)), 2);
 * ```
 *
 * @module
 */

export * from "./access.ts";
export * from "./convert.ts";
export * from "./core.ts";
export * from "./mutation.ts";
export * from "./search.ts";
