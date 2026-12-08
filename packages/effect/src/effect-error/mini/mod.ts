/**
 * Tree-shakable `EffectError`: how an effect fails, `Failed(error)` with its
 * typed error or `ExceptionOccurred(exception)` when a callback threw; for
 * method chaining, import `@sekhmet/effect/effect-error` instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Failed, isFailed } from "@sekhmet/effect/effect-error/mini";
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
