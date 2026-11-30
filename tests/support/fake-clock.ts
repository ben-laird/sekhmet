/**
 * A clock the test moves by hand, in the shape of `@sekhmet/breaker`'s
 * `Clock`, so no test waits on real time.
 *
 * @module
 */

import type { Clock } from "@sekhmet/breaker";
import { invariant } from "@sekhmet/workflow/invariant";

/**
 * A clock that starts at 0 ms and moves only when the test advances it.
 */
export interface FakeClock {
	/** The time now, in milliseconds; pass it as a breaker's `clock` */
	readonly clock: Clock;
	/**
	 * Moves the time forward. Panics on a negative or non-finite step, since
	 * a clock that runs backward is a bug in the test.
	 *
	 * @param ms How far to move the time, in milliseconds
	 */
	readonly advance: (ms: number) => void;
}

/**
 * Builds a {@linkcode FakeClock} at 0 ms. Build one per test.
 *
 * @returns The clock, and the function that advances it
 *
 * @example
 * ```ts ignore
 * const { clock, advance } = fakeClock();
 * const breaker = new Breaker({ clock, panics });
 *
 * advance(COOLDOWN_MS);
 * ```
 */
export function fakeClock(): FakeClock {
	let now = 0;
	return {
		clock: () => now,
		advance: (ms) => {
			invariant(Number.isFinite(ms) && ms >= 0, {
				expectedBehavior: "a fake clock should only move forward",
			});
			now += ms;
		},
	};
}
