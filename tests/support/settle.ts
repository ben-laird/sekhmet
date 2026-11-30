/**
 * Settling `@std/testing`'s `FakeTime`: running every pending timer, with
 * the microtasks between them, so work that hops through promises and 0 ms
 * timers finishes without a real wait.
 *
 * @module
 */

import type { FakeTime } from "@std/testing/time";

/**
 * Runs every pending fake timer in due order, flushing microtasks before
 * each, until none is left. A timer or promise that a timer or microtask
 * schedules runs too, so a chain of them settles; the clock ends at the
 * last timer's due time. It never returns while a timer keeps re-arming
 * itself, so stop such a timer before settling.
 *
 * @param options.time The fake time to settle
 *
 * @example
 * ```ts ignore
 * using time = new FakeTime();
 * const fiber = fork(effectRuntime(macrotask()), Success(42));
 *
 * await settle({ time });
 * ```
 */
export async function settle({
	time,
}: {
	readonly time: FakeTime;
}): Promise<void> {
	do {
		await time.runMicrotasks();
	} while (time.next());
}
