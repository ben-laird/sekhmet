/**
 * Tree-shakable `ParseSyncError`: why `parseSync` gave no output,
 * `ParseError(error)` when the schema rejected the input, or
 * `UnexpectedAsyncParse` when the schema needed a promise; for method
 * chaining, import `@sekhmet/schema/parse-sync-error` instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { union } from "@sekhmet/enum/core/mini";
 * import { isParseError, ParseError } from "@sekhmet/schema/parse-sync-error/mini";
 *
 * const error = ParseError("odd");
 *
 * assertEquals(isParseError(error), true, "a rejection should be a parse error");
 * if (isParseError(error)) assertEquals(union(error), "odd", "it should hold the schema's error");
 * ```
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./predicates.ts";
export * from "./transform.ts";
export * from "./unwrap.ts";
