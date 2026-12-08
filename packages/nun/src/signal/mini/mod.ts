/**
 * Tree-shakable `Signal`: what a node delivers, `Next(value)`, then at most
 * one terminal, `Done()`, `Failed(error)`, `Closed({ by })` or
 * `Panicked(payload)`; for method
 * chaining, import `@sekhmet/nun/signal` instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Closed, isClosedAnd, isTerminal, Next } from "@sekhmet/nun/signal/mini";
 *
 * const severed = Closed({ by: "sender" });
 *
 * assertEquals(isTerminal(Next(1)), false);
 * assertEquals(isClosedAnd(severed, ({ by }) => by === "sender"), true);
 * ```
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./predicates.ts";
export * from "./transform.ts";
export * from "./unwrap.ts";
