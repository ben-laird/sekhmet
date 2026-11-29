/**
 * Tree-shakable `Entry`: one key's place in a dict, `Occupied` or
 * `Vacant`, which switches in place as it inserts or removes. Every
 * operation is a free function taking the entry first; for method
 * chaining, import `@sekhmet/collections/entry` instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { dict } from "@sekhmet/collections/dict";
 * import { andModify, orInsert } from "@sekhmet/collections/entry/mini";
 *
 * const counts = dict<string, number>();
 * for (const word of ["to", "be", "or", "not", "to", "be"]) {
 * 	orInsert(andModify(counts.entry(word), (n) => n + 1), 1);
 * }
 *
 * assertEquals([...counts], [["to", 2], ["be", 2], ["or", 1], ["not", 1]]);
 * ```
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./mutation.ts";
export * from "./predicates.ts";
export * from "./unwrap.ts";
