/**
 * Tree-shakable `Vow`: a synchronous, promise-like value that is `Pending`
 * until resolved, then `Resolved` with its value. Every operation is a free
 * function taking the vow first; for method chaining, import
 * `@sekhmet/vow` instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { map, vowWithResolver } from "@sekhmet/vow/mini";
 *
 * const { vow, resolve } = vowWithResolver<number>();
 * const seen: number[] = [];
 * map(vow, (n) => seen.push(n * 2));
 *
 * resolve(21);
 * assertEquals(seen, [42]); // ran synchronously inside resolve
 * ```
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./impl.ts";
export * from "./predicates.ts";
