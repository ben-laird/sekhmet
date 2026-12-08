/**
 * Tree-shakable `Ending`: how a stream ended when nothing failed, `Done()`
 * (the producer finished) or `Closed({ by })` (a view severed the
 * connection); for method chaining, import `@sekhmet/nun/ending` instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Closed, Done, isClosedAnd, isDone } from "@sekhmet/nun/ending/mini";
 *
 * assertEquals(isDone(Done()), true);
 * assertEquals(isClosedAnd(Closed({ by: "sender" }), ({ by }) => by === "sender"), true);
 * ```
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./match.ts";
export * from "./predicates.ts";
export * from "./unwrap.ts";
