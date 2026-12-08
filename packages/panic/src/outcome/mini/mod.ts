/**
 * Tree-shakable `Outcome`: what came of running work inside a panic
 * boundary, `Ok(value)` (it returned) or `Panicked(payload)` (it threw).
 * Work that can fail returns a `Result`, so its boundary returns an
 * `Outcome<Result<T, E>, P>`. Every operation is a free function taking the
 * outcome first; for method chaining, import `@sekhmet/panic/outcome`
 * instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Err, type Result, unwrapOr } from "@sekhmet/enum/result/mini";
 * import { Ok, type Outcome, Panicked, isPanicked, map, unwrap } from "@sekhmet/panic/outcome/mini";
 *
 * const failed: Outcome<Result<number, string>> = Ok(Err("not found"));
 * const bug: Outcome<Result<number, string>> = Panicked("boom");
 *
 * assertEquals(unwrap(map(Ok(20), (n) => n + 1)), 21);
 * // An expected error lives in the Result: fall back on it there
 * assertEquals(unwrapOr(unwrap(failed), 0), 0);
 * // A panic is never an expected error: map passes it through
 * assertEquals(isPanicked(map(bug, (r) => r)), true);
 * ```
 *
 * @module
 */

export * from "./combinators.ts";
export * from "./convert.ts";
export * from "./core.ts";
export * from "./panic.ts";
export * from "./predicates.ts";
export * from "./transform.ts";
export * from "./unwrap.ts";
