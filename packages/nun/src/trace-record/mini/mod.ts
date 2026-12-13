/**
 * Tree-shakable `NunRecord`: what a nun node tells a `Tracer` it did,
 * `Opened`, `Sent`, `Delivery`, `Linked`, `Unlinked` or `Finished`, as
 * plain data that serializes through `toJSON`; for method chaining,
 * import `@sekhmet/nun/trace-record` instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isSent, Sent } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(isSent(Sent({ node: 1, signal: "Next" })), true);
 * ```
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./predicates.ts";
export * from "./unwrap.ts";
