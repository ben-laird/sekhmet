/**
 * `Vow`: a synchronous, promise-like value built on `Enum`. A vow is
 * `Pending` until resolved, then `Resolved` with its value; dependents run
 * as soon as it resolves, in the same call stack. `wait` bridges a vow to a
 * promise; `@sekhmet/panic`'s `catchUnwind` turns a promise into a vow.
 *
 * This is the main, method-chaining API: `vow.map(f).zip(other)`. Its `Vow`
 * extends the mini `Vow` from `@sekhmet/vow/mini`, whose operations are
 * tree-shakable free functions, so every mini function accepts it too.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { vowWithResolver } from "@sekhmet/vow";
 *
 * const { vow, resolve } = vowWithResolver<number>();
 * const seen: number[] = [];
 * vow.map((n) => n * 2).map((n) => seen.push(n));
 *
 * resolve(21);
 * assertEquals(seen, [42]); // ran synchronously inside resolve
 * assertEquals(await vow.map(String).wait(), "21");
 * ```
 *
 * @module
 */

export * from "./src/main/mod.ts";
