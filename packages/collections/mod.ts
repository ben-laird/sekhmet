/**
 * `@sekhmet/collections`: mutable, Option-first collections. Reads say
 * "maybe" with an `Option` instead of `undefined`, so
 * `noUncheckedIndexedAccess` stops costing a check on every read.
 *
 * - **{@linkcode List}** wraps a native array: `get`, `first`, `last`,
 *   `pop`, `shift` and `find` return an `Option`, `push` and `set` return a
 *   `Result` whose `ListError` hands the value back, and `binarySearch`
 *   returns `Ok(index)` or `Err(insertAt)`, compared with an `Ordering`.
 * - **{@linkcode Dict}** wraps a native `Map`: `get`, `insert` and `remove`
 *   return an `Option`, keys compare as `Map` does or by a projection
 *   (`keyedBy`), and `entry` returns an {@linkcode Entry}, `Occupied` or
 *   `Vacant`, for insert-or-update.
 *
 * This root entrypoint is the method-chaining (main) form of every
 * feature. Each also has a tree-shakable `…/mini` entrypoint of free
 * functions: `@sekhmet/collections/list/mini`, `…/dict/mini`,
 * `…/entry/mini` and `…/list-error/mini`.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { dict, fromArray } from "@sekhmet/collections";
 *
 * const words = fromArray(["to", "be", "or", "not", "to", "be"]);
 * const counts = dict<string, number>();
 * for (const word of words) {
 * 	counts.entry(word).andModify((n) => n + 1).orInsert(1);
 * }
 *
 * assertEquals(counts.get("be").unwrapOr(0), 2);
 * assertEquals(words.last().unwrap(), "be");
 * ```
 *
 * @module
 */

export * from "./src/dict/main/mod.ts";
export * from "./src/entry/main/mod.ts";
export * from "./src/list/main/mod.ts";
export * from "./src/list-error/main/mod.ts";
