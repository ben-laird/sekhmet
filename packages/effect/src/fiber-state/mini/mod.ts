/**
 * Tree-shakable `FiberState`: where a fiber is in its run, `Queued`,
 * `Running`, `Suspended` or `Complete`, and the records the first three
 * hold; for method chaining, import `@sekhmet/effect/fiber-state` instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Success } from "@sekhmet/effect/effect/mini";
 * import { isQueued, Queued, type QueuedFiberState } from "@sekhmet/effect/fiber-state/mini";
 *
 * const queuedState: QueuedFiberState<void, number, string> = { effect: Success(1), finalizers: [] };
 *
 * assertEquals(isQueued(Queued(queuedState)), true);
 * ```
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./predicates.ts";
export * from "./unwrap.ts";
