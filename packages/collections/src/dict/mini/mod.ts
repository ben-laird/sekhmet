/**
 * Tree-shakable `Dict`: a mutable map whose reads return an `Option`, with
 * keys compared as `Map` does (`dict`, `fromMap`, `fromEntries`) or by a
 * projection (`keyedBy`), and an `Entry` enum for insert-or-update. Every
 * operation is a free function taking the dict first; for method chaining,
 * import `@sekhmet/collections/dict` instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { fromEntries, get, remove } from "@sekhmet/collections/dict/mini";
 *
 * const ports = fromEntries([["http", 80], ["https", 443]]);
 *
 * assertEquals(unwrap(remove(ports, "http")), 80);
 * assertEquals(isNone(get(ports, "http")), true);
 * ```
 *
 * @module
 */

export * from "./access.ts";
export * from "./convert.ts";
export * from "./core.ts";
export * from "./entry.ts";
export * from "./mutation.ts";
