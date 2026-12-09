/**
 * Time, passed in: the {@linkcode Scheduler} interface, the
 * {@linkcode realScheduler} on the runtime's timers, and the
 * {@linkcode VirtualScheduler}, whose clock moves only when it runs.
 *
 * @module
 */

import { issue } from "@sekhmet/issue/issue/mini/core";
import { raiseToPanic } from "@sekhmet/issue/issue/mini/raise";
import { describeThrown } from "@sekhmet/panic/mini/describe";

/**
 * Cancels scheduled work that hasn't run.
 *
 * @returns Whether the work was still pending, so this call cancelled it
 */
export type Cancel = () => boolean;

/** Work to run after a delay. */
export interface Task {
	/** What to run. */
	readonly work: () => void;
	/** How long to wait first, in milliseconds: finite and not negative. */
	readonly delay: number;
}

/**
 * A clock and a way to defer work: every time-based operator takes one.
 * Nothing in nun has a default, so the same graph runs on real time or on
 * virtual time depending only on what it is given.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { type Scheduler, VirtualScheduler } from "@sekhmet/nun/scheduler";
 *
 * const scheduler: Scheduler = new VirtualScheduler();
 * const heard: number[] = [];
 * scheduler.schedule({ work: () => void heard.push(scheduler.now()), delay: 40 });
 * ```
 */
export interface Scheduler {
	/**
	 * Reads the clock.
	 *
	 * @returns The current time, in milliseconds
	 */
	now(): number;
	/**
	 * Runs a task's work once its delay has passed.
	 *
	 * @param task The work and its delay
	 * @returns Cancels it
	 */
	schedule(task: Task): Cancel;
}

/**
 * A scheduler on the runtime's own clock and timers: `Date.now`,
 * `setTimeout` and `clearTimeout`, which every JavaScript runtime has.
 *
 * @returns A new real scheduler
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { realScheduler } from "@sekhmet/nun/scheduler";
 *
 * const scheduler = realScheduler();
 * const ran = await new Promise<boolean>((resolve) => {
 * 	scheduler.schedule({ work: () => resolve(true), delay: 0 });
 * });
 * assertEquals(ran, true);
 * ```
 */
export function realScheduler(): Scheduler {
	return {
		now: () => Date.now(),
		schedule: ({ work, delay }) => {
			checkDelay(delay);
			let pending = true;
			const id = setTimeout(() => {
				pending = false;
				work();
			}, delay);
			return () => {
				if (!pending) {
					return false;
				}
				pending = false;
				clearTimeout(id);
				return true;
			};
		},
	};
}

/** A scheduled task, ordered by when it is due and then by when it was scheduled. */
interface Entry {
	readonly at: number;
	readonly order: number;
	readonly work: () => void;
}

/**
 * A scheduler on a virtual clock: nothing runs until {@linkcode run}, which
 * drains every task synchronously, in order of due time (then of
 * scheduling), moving the clock to each task's time as it runs it. Work
 * scheduled while it runs joins the same queue, so a whole timeline runs
 * in one call, deterministically. This is what makes nun's synchronous
 * internals testable in fake time.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { VirtualScheduler } from "@sekhmet/nun/scheduler";
 *
 * const scheduler = new VirtualScheduler();
 * const heard: string[] = [];
 * scheduler.schedule({ work: () => void heard.push(`b@${scheduler.now()}`), delay: 20 });
 * scheduler.schedule({
 * 	work: () => {
 * 		heard.push(`a@${scheduler.now()}`);
 * 		scheduler.schedule({ work: () => void heard.push(`c@${scheduler.now()}`), delay: 15 });
 * 	},
 * 	delay: 10,
 * });
 *
 * scheduler.run();
 * assertEquals(heard, ["a@10", "b@20", "c@25"]);
 * ```
 */
export class VirtualScheduler implements Scheduler {
	#clock = 0;
	#order = 0;
	readonly #queue: Entry[] = [];

	/**
	 * Reads the virtual clock, which starts at 0.
	 *
	 * @returns The current virtual time, in milliseconds
	 */
	now(): number {
		return this.#clock;
	}

	/**
	 * Queues a task for the virtual time `now() + delay`.
	 *
	 * @param task The work and its delay
	 * @returns Cancels it
	 */
	schedule({ work, delay }: Task): Cancel {
		checkDelay(delay);
		const entry: Entry = {
			at: this.#clock + delay,
			order: this.#order++,
			work,
		};
		const queue = this.#queue;
		let index = queue.findIndex((other) => {
			return (
				other.at > entry.at ||
				(other.at === entry.at && other.order > entry.order)
			);
		});
		if (index < 0) {
			index = queue.length;
		}
		queue.splice(index, 0, entry);
		return () => {
			const at = queue.indexOf(entry);
			if (at < 0) {
				return false;
			}
			queue.splice(at, 1);
			return true;
		};
	}

	/**
	 * Lists when each pending task is due, in the order {@linkcode run} will
	 * run them: by due time, then by scheduling order. A cancelled task isn't
	 * pending, nor is one that has run; one scheduled while running is. The
	 * count of pending tasks is its `length`, so a test can show that a
	 * release cancelled its timer.
	 *
	 * @returns A fresh, read-only snapshot of the due times, in milliseconds
	 *
	 * @example
	 * ```ts
	 * import { assertEquals } from "@std/assert";
	 * import { VirtualScheduler } from "@sekhmet/nun/scheduler";
	 *
	 * const scheduler = new VirtualScheduler();
	 * scheduler.schedule({ work: () => {}, delay: 30 });
	 * const cancel = scheduler.schedule({ work: () => {}, delay: 10 });
	 * scheduler.schedule({ work: () => {}, delay: 20 });
	 * assertEquals(scheduler.pending(), [10, 20, 30]);
	 *
	 * cancel();
	 * assertEquals(scheduler.pending(), [20, 30]);
	 *
	 * scheduler.run();
	 * assertEquals(scheduler.pending(), []);
	 * ```
	 */
	pending(): readonly number[] {
		return Object.freeze(this.#queue.map((entry) => entry.at));
	}

	/**
	 * Runs every queued task, and every task they queue, in order, moving
	 * the clock to each one's time. A task that throws is a panic: it
	 * propagates, and the tasks after it stay queued.
	 */
	run(): void {
		for (
			let entry = this.#queue.shift();
			entry !== undefined;
			entry = this.#queue.shift()
		) {
			this.#clock = entry.at;
			entry.work();
		}
	}
}

/** The facts of a `nun/InvalidDelay` issue: the delay given. */
interface InvalidDelayInfo {
	readonly delay: number;
}

/** Panics with `nun/InvalidDelay` unless `delay` is finite and non-negative. */
function checkDelay(delay: number): void {
	if (Number.isFinite(delay) && delay >= 0) {
		return;
	}
	raiseToPanic(
		issue<InvalidDelayInfo>({
			value: { delay },
			code: "nun/InvalidDelay",
			message: "A task's delay must be a finite, non-negative number.",
		}),
		{ message: `schedule got a delay of ${describeThrown(delay)}` },
	);
}
