/**
 * The {@linkcode SchedulerState} class and its `Idle`, `Scheduled` and `Running`
 * constructors.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini";

/**
 * The variants of a {@linkcode SchedulerState}, for type-level work on them.
 */
type Variants = Split<{
	/** No tasks are queued, and no drain turn is pending. */
	Idle: [];
	/** Tasks are queued, and a drain turn is waiting for the scheduling function. */
	Scheduled: [];
	/** The scheduler is running tasks inside a drain turn. */
	Running: [];
}>;

export type { Variants as SchedulerStateVariants };

/**
 * Where a `Scheduler` (`@sekhmet/effect/scheduler`) is in its cycle: `Idle` (nothing queued), `Scheduled` (a drain turn is
 * pending) or `Running` (inside a drain turn).
 *
 * A scheduler's state changes in place as it runs, so a predicate's narrowing
 * holds only until the scheduler next moves.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { Idle } from "@sekhmet/effect/scheduler-state/mini";
 *
 * const line = match(Idle())({
 * 	Idle: () => "idle",
 * 	Scheduled: () => "scheduled",
 * 	Running: () => "running",
 * });
 *
 * assertEquals(line, "idle");
 * ```
 */
export class SchedulerState extends Enum<Variants> {}

/**
 * No tasks are queued, and no drain turn is pending.
 *
 * @returns The `Idle` scheduler state
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Idle, isIdle } from "@sekhmet/effect/scheduler-state/mini";
 *
 * assertEquals(isIdle(Idle()), true);
 * ```
 */
export function Idle(): SchedulerState {
	return new SchedulerState("Idle");
}

/**
 * Tasks are queued, and a drain turn is waiting for the scheduling function.
 *
 * @returns The `Scheduled` scheduler state
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isScheduled, Scheduled } from "@sekhmet/effect/scheduler-state/mini";
 *
 * assertEquals(isScheduled(Scheduled()), true);
 * ```
 */
export function Scheduled(): SchedulerState {
	return new SchedulerState("Scheduled");
}

/**
 * The scheduler is running tasks inside a drain turn.
 *
 * @returns The `Running` scheduler state
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isRunning, Running } from "@sekhmet/effect/scheduler-state/mini";
 *
 * assertEquals(isRunning(Running()), true);
 * ```
 */
export function Running(): SchedulerState {
	return new SchedulerState("Running");
}
