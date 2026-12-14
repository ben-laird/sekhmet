/**
 * Tree-shakable `EffectEnd`: how an effect ended, `Disposed()` (its
 * lifetime ended) or `Panicked(payload)` (its body panicked); for method
 * chaining, import `@sekhmet/atum/effect-end` instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Disposed, isDisposed, isPanicked, Panicked } from "@sekhmet/atum/effect-end/mini";
 *
 * assertEquals(isDisposed(Disposed()), true);
 * assertEquals(isPanicked(Panicked(new Error("boom"))), true);
 * ```
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./predicates.ts";
export * from "./unwrap.ts";
