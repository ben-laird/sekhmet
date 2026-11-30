/**
 * Testing a scheduler state: `isIdle`, `isScheduled` and `isRunning`.
 *
 * @module
 */

import { type Enum, type Isolate, isolate } from "@sekhmet/enum/core/mini";
import type { SchedulerState, SchedulerStateVariants } from "./core.ts";

/**
 * Checks whether a scheduler state is `Idle`: no tasks are queued, and no drain turn is pending.
 *
 * Narrows the variant.
 *
 * @param self The scheduler state to check
 * @returns Whether it is `Idle`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Idle, isIdle, Scheduled, type SchedulerState } from "@sekhmet/effect/scheduler-state/mini";
 *
 * const held: SchedulerState = Idle();
 * const other: SchedulerState = Scheduled();
 *
 * assertEquals(isIdle(held), true);
 * assertEquals(isIdle(other), false);
 * ```
 */
export function isIdle(
	self: SchedulerState,
): self is Enum<Isolate<SchedulerStateVariants, "Idle">> & SchedulerState {
	return isolate(self, "Idle");
}

/**
 * Checks whether a scheduler state is `Scheduled`: tasks are queued, and a drain turn is waiting for the scheduling function.
 *
 * Narrows the variant.
 *
 * @param self The scheduler state to check
 * @returns Whether it is `Scheduled`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isScheduled, Running, Scheduled, type SchedulerState } from "@sekhmet/effect/scheduler-state/mini";
 *
 * const held: SchedulerState = Scheduled();
 * const other: SchedulerState = Running();
 *
 * assertEquals(isScheduled(held), true);
 * assertEquals(isScheduled(other), false);
 * ```
 */
export function isScheduled(
	self: SchedulerState,
): self is Enum<Isolate<SchedulerStateVariants, "Scheduled">> & SchedulerState {
	return isolate(self, "Scheduled");
}

/**
 * Checks whether a scheduler state is `Running`: the scheduler is running tasks inside a drain turn.
 *
 * Narrows the variant.
 *
 * @param self The scheduler state to check
 * @returns Whether it is `Running`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Idle, isRunning, Running, type SchedulerState } from "@sekhmet/effect/scheduler-state/mini";
 *
 * const held: SchedulerState = Running();
 * const other: SchedulerState = Idle();
 *
 * assertEquals(isRunning(held), true);
 * assertEquals(isRunning(other), false);
 * ```
 */
export function isRunning(
	self: SchedulerState,
): self is Enum<Isolate<SchedulerStateVariants, "Running">> & SchedulerState {
	return isolate(self, "Running");
}
