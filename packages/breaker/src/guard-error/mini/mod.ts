/**
 * Tree-shakable `GuardError`: how a guarded recovery failed, `Failed(error)`
 * when the call ran and its recovery failed, or `Blocked(details)` when the
 * breaker turned it away and the policy blocked it; for method chaining,
 * import `@sekhmet/breaker/guard-error` instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { union } from "@sekhmet/enum/core/mini";
 * import { Failed, isFailed } from "@sekhmet/breaker/guard-error/mini";
 *
 * const error = Failed<string>("timeout");
 *
 * assertEquals(isFailed(error), true);
 * if (isFailed(error)) assertEquals(union(error), "timeout");
 * ```
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./predicates.ts";
export * from "./transform.ts";
export * from "./unwrap.ts";
