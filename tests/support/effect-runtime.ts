/**
 * An `@sekhmet/effect` runtime on a chosen schedule, for tests that fork
 * fibers without building a scheduler by hand.
 *
 * @module
 */

import { Runtime } from "@sekhmet/effect/runtime";
import { type ScheduleFn, Scheduler } from "@sekhmet/effect/scheduler";

/**
 * Builds a runtime with no input, whose fibers run on a fresh scheduler that
 * dispatches its turns with `schedule`. Build one per test, so no fiber of
 * one test shares a scheduler with another's.
 *
 * @param schedule When the scheduler runs its turns: `sync()` runs a fiber
 *   inside the call that forks or resumes it, `microtask()` and
 *   `macrotask()` on a later tick
 * @returns The runtime, to pass to `fork`
 *
 * @example
 * ```ts ignore
 * const runtime = effectRuntime(sync());
 * const fiber = fork(runtime, Success(42));
 * ```
 */
export function effectRuntime(schedule: ScheduleFn): Runtime<undefined> {
	return new Runtime({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule }) },
	});
}
