/**
 * Tree-shakable `Signal`: what a node delivers, `Next(value)`, then at
 * most one `Ended(outcome)`, whose `Outcome` is `Ok(end)` or
 * `Panicked(payload)`; for method chaining, import `@sekhmet/nun/signal`
 * instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Closed } from "@sekhmet/nun/ending/mini";
 * import { Ended, isEnded, Next, unwrap } from "@sekhmet/nun/signal/mini";
 * import { Ok } from "@sekhmet/panic/outcome/mini";
 *
 * assertEquals(unwrap(Next(1)), 1);
 * assertEquals(isEnded(Ended(Ok(Closed({ by: "sender" })))), true);
 * ```
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./match.ts";
export * from "./predicates.ts";
export * from "./transform.ts";
export * from "./unwrap.ts";
