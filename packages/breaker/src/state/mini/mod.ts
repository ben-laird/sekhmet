/**
 * Tree-shakable `BreakerState`: a breaker's snapshot, `Closed({ failures,
 * era })`, `Open(since)` or `HalfOpen(trials)`. A snapshot never changes,
 * so `isClosed`, `isOpen` and `isHalfOpen` narrow it soundly; for method
 * chaining, import `@sekhmet/breaker/state` instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { union } from "@sekhmet/enum/core/mini";
 * import { Closed, isClosed } from "@sekhmet/breaker/state/mini";
 *
 * const state = Closed({ failures: 2, era: 0 });
 *
 * assertEquals(isClosed(state), true);
 * if (isClosed(state)) assertEquals(union(state).failures, 2);
 * ```
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./predicates.ts";
export * from "./unwrap.ts";
