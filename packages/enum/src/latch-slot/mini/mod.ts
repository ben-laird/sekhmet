/**
 * Tree-shakable `LatchSlot`: a place that holds a `Latch` and switches it
 * between its two states. Every operation is a free function taking the slot
 * first; for method chaining, import `@sekhmet/enum/latch-slot` instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Active, unwrapInactive } from "@sekhmet/enum/latch/mini";
 * import { deactivate, isActive, latchSlot, state } from "@sekhmet/enum/latch-slot/mini";
 *
 * const connection = latchSlot<string, string>(Active("socket"));
 * deactivate(connection, "closed by peer");
 *
 * assertEquals(isActive(connection), false);
 * assertEquals(unwrapInactive(state(connection)), "closed by peer");
 * ```
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./mutation.ts";
export * from "./predicates.ts";
