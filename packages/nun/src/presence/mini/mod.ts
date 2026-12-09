/**
 * Tree-shakable `Presence`: who is listening to a node, `Joined({ count })`
 * (an observer attached) or `Left({ count })` (one detached), each with the
 * count it leaves; for method chaining, import `@sekhmet/nun/presence`
 * instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { count, isLeftAnd, Joined, Left } from "@sekhmet/nun/presence/mini";
 *
 * assertEquals(count(Joined({ count: 2 })), 2);
 * assertEquals(isLeftAnd(Left({ count: 0 }), ({ count }) => count === 0), true);
 * ```
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./predicates.ts";
export * from "./unwrap.ts";
