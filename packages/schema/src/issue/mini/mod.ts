/**
 * Tree-shakable `SchemaIssue`: why a built-in schema rejected a value, with
 * a constructor, predicates, an accessor and unwraps per variant, `input`
 * for the rejected value, and `formatIssue` for a default message; for
 * method chaining, import `@sekhmet/schema/issue` instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { formatIssue, isTooSmall, TooSmall } from "@sekhmet/schema/issue/mini";
 *
 * const issue = TooSmall({ input: "ab", origin: "string", minimum: 3, inclusive: true });
 *
 * assertEquals(isTooSmall(issue), true, "a TooSmall issue should be one");
 * assertEquals(
 * 	formatIssue(issue),
 * 	"Too small: expected string to have >= 3 characters",
 * 	"it should render a default message",
 * );
 * ```
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./format.ts";
export * from "./predicates.ts";
export * from "./unwrap.ts";
