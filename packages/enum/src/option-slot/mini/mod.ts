/**
 * Tree-shakable `OptionSlot`: a place that holds an `Option` and changes which
 * one it holds. Every operation is a free function taking the slot first; for
 * method chaining, import `@sekhmet/enum/option-slot` instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { None, unwrap } from "@sekhmet/enum/option/mini";
 * import { getOrInsertWith, isNone, optionSlot, take } from "@sekhmet/enum/option-slot/mini";
 *
 * const cache = optionSlot<number>(None());
 *
 * assertEquals(getOrInsertWith(cache, () => 42), 42);
 * assertEquals(unwrap(take(cache)), 42);
 * assertEquals(isNone(cache), true);
 * ```
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./mutation.ts";
export * from "./predicates.ts";
