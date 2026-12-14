/**
 * Tree-shakable `ThothRecord`: what the recorder writes into a trace
 * itself, a `Mark` you put there or the `End` of a span, as plain data that
 * serializes through `toJSON`; for method chaining, import
 * `@sekhmet/thoth/record` instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isMark, Mark } from "@sekhmet/thoth/record/mini";
 *
 * assertEquals(isMark(Mark({ label: "act" })), true);
 * ```
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./predicates.ts";
export * from "./unwrap.ts";
