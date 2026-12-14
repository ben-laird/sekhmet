/**
 * Tree-shakable `Listener`: one observer attached to a node, as a graph
 * handle lists it, `Operator({ node })` (an operator, feeding `node`) or
 * `Subscriber()` (a plain subscription); for method chaining, import
 * `@sekhmet/nun/listener` instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isSubscriber, Subscriber } from "@sekhmet/nun/listener/mini";
 *
 * assertEquals(isSubscriber(Subscriber()), true);
 * ```
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./predicates.ts";
export * from "./unwrap.ts";
