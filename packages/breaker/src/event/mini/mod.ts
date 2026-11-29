/**
 * Tree-shakable `BreakerEvent`: what a breaker's machine is sent,
 * `success(admitted)`, `failure(admitted)`, `probe()` or `trial()`. Each
 * constructor returns its own variant, so an event can be sent from a
 * narrowed snapshot; for method chaining, import `@sekhmet/breaker/event`
 * instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { union } from "@sekhmet/enum/core/mini";
 * import { isSuccess, success } from "@sekhmet/breaker/event/mini";
 *
 * const event = success({ through: "trial", generation: 5 });
 *
 * assertEquals(isSuccess(event), true);
 * assertEquals(union(event).generation, 5);
 * ```
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./predicates.ts";
export * from "./unwrap.ts";
