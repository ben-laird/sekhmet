/**
 * Tree-shakable `SchedulerState`: where a scheduler is in its cycle, `Idle`,
 * `Scheduled` or `Running`; for method chaining, import
 * `@sekhmet/effect/scheduler-state` instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Idle, isIdle } from "@sekhmet/effect/scheduler-state/mini";
 *
 * assertEquals(isIdle(Idle()), true);
 * ```
 *
 * @module
 */

export * from "./core.ts";
export * from "./predicates.ts";
