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
 * @returns Whether the work was still pending, so this call canceled it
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
 * Waits for the promise continuations a virtual scheduler's task woke to
 * run: what its async drives, `runAsync` and `advanceByAsync`, await before
 * the first task and after each one. It resolves once the runtime is ready
 * for the drive to look at the queue again.
 *
 * @returns A promise that resolves after the turn
 */
export type Turn = () => Promise<void>;

/**
 * Makes a {@linkcode Turn} that waits one macrotask turn, the turn a
 * {@linkcode VirtualScheduler} takes unless it is given one. The microtask
 * queue drains before any macrotask runs, so every continuation a task woke
 * has run by then, however long its chain of `await`s; a fixed count of
 * `await Promise.resolve()` covers only chains up to that depth.
 *
 * A turn posts a message to a fresh `MessageChannel`, closing both ports
 * once it arrives, rather than `setTimeout(0)`, which most runtimes clamp to
 * a millisecond or more a turn. Not every runtime delivers a message as a
 * macrotask: workerd dispatches it as a microtask, before a chain of
 * `await`s has finished. So the turn checks: a sentinel two promise links
 * long, started before the message is posted, has finished by the time a
 * macrotask's message arrives. If it hasn't, the turn finishes with
 * `setTimeout(0)`, and the turn function remembers to use `setTimeout(0)`
 * from then on, as it does from the start on a runtime with no
 * `MessageChannel` (nun decision R23).
 *
 * @returns A turn that remembers how this runtime takes a macrotask
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { defineMacrotaskTurn } from "@sekhmet/nun/scheduler";
 *
 * const turn = defineMacrotaskTurn();
 * let woke = false;
 * void (async () => {
 * 	for (let depth = 0; depth < 100; depth++) {
 * 		await Promise.resolve();
 * 	}
 * 	woke = true;
 * })();
 *
 * await turn();
 * assertEquals(woke, true);
 * ```
 */
export function defineMacrotaskTurn(): Turn {
	let method: TurnMethod =
		typeof MessageChannel === "function" ? "message" : "timer";
	return async () => {
		if (method === "message" && (await messageTurn())) {
			return;
		}
		method = "timer";
		await timerTurn();
	};
}

/** How a macrotask turn waits: by a message, until one proves too early. */
type TurnMethod = "message" | "timer";

/**
 * Posts a message to a fresh `MessageChannel` and resolves once it arrives:
 * `true` if a two-link sentinel started first had finished by then, so the
 * message came as a macrotask. Two links, because workerd dispatches the
 * message as a microtask queued by `postMessage`, after the first link.
 */
function messageTurn(): Promise<boolean> {
	return new Promise((resolve) => {
		let drained = false;
		void Promise.resolve()
			.then(() => {})
			.then(() => {
				drained = true;
			});
		// {}
		const { port1, port2 } = new MessageChannel();
		port1.onmessage = () => {
			port1.close();
			port2.close();
			resolve(drained);
		};
		port2.postMessage(undefined);
	});
}

/** Waits one `setTimeout(0)`, a macrotask on every runtime. */
function timerTurn(): Promise<void> {
	return new Promise((resolve) => {
		setTimeout(resolve, 0);
	});
}

/** What a {@linkcode VirtualScheduler} is built with; every field is optional. */
export interface VirtualSchedulerOptions {
	/**
	 * What its async drives await between tasks: a fresh
	 * {@linkcode defineMacrotaskTurn} unless given. Pass your own to wrap
	 * one (to count turns, say).
	 */
	readonly turn?: Turn;
}

/**
 * The most tasks one drive of a {@linkcode VirtualScheduler} runs: one call
 * of `run`, `advanceBy`, `runAsync` or `advanceByAsync`. A drive with more
 * due than this panics with a `nun/RunawayTimeline` issue instead of
 * spinning forever, as a timer that re-arms itself would make `run` spin.
 * A timeline that is meant to be long is driven in steps: each `advanceBy`
 * call has a budget of its own.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { VIRTUAL_TASK_LIMIT } from "@sekhmet/nun/scheduler";
 *
 * assertEquals(VIRTUAL_TASK_LIMIT, 10_000);
 * ```
 */
export const VIRTUAL_TASK_LIMIT: number = 10_000;

/**
 * A scheduler on a virtual clock: nothing runs until a test drives it, and
 * the clock moves only as it does. Tasks run in order of due time, then of
 * scheduling, with the clock set to each task's time as it runs, and work
 * scheduled while it runs joins the same queue, so a timeline runs
 * deterministically. This is what makes nun's synchronous internals
 * testable in fake time. It has four drives:
 *
 * - {@linkcode run} drains the whole queue synchronously.
 * - {@linkcode advanceBy} runs what is due within a span, then sets the
 *   clock to its end, so a timer that re-arms itself stops there.
 * - {@linkcode runAsync} and {@linkcode advanceByAsync} do the same, but let
 *   promise continuations run between tasks, so code that `await`s a timer
 *   reads the time it woke at, and a timer it schedules after an `await`
 *   isn't missed.
 *
 * Each drive runs at most {@linkcode VIRTUAL_TASK_LIMIT} tasks. The async
 * drives' turn is passed in, as the clock is: a fresh
 * {@linkcode defineMacrotaskTurn} unless the constructor is given a
 * {@linkcode Turn}.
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
	readonly #turn: Turn;

	/**
	 * Makes a virtual scheduler with its clock at 0 and nothing queued.
	 *
	 * @param options What it is built with: `turn`, what its async drives
	 *   await between tasks, a fresh {@linkcode defineMacrotaskTurn} unless
	 *   given
	 *
	 * @example
	 * ```ts
	 * import { assertEquals } from "@std/assert";
	 * import {
	 * 	defineMacrotaskTurn,
	 * 	VirtualScheduler,
	 * } from "@sekhmet/nun/scheduler";
	 *
	 * const macrotask = defineMacrotaskTurn();
	 * let turns = 0;
	 * const scheduler = new VirtualScheduler({
	 * 	turn: () => {
	 * 		turns++;
	 * 		return macrotask();
	 * 	},
	 * });
	 * scheduler.schedule({ work: () => {}, delay: 10 });
	 *
	 * await scheduler.runAsync();
	 * assertEquals(turns, 2, "one before the task, one after it");
	 * ```
	 */
	constructor({ turn }: VirtualSchedulerOptions = {}) {
		this.#turn = turn ?? defineMacrotaskTurn();
	}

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
	 * Lists when each pending task is due, in the order the drives will run
	 * them: by due time, then by scheduling order. A canceled task isn't
	 * pending, nor is one that has run; one scheduled while running is. The
	 * count of pending tasks is its `length`, so a test can show that a
	 * release canceled its timer.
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
	 * the clock to each one's time, all synchronously: no promise
	 * continuation runs until it returns. A task that throws is a panic: it
	 * propagates, and the tasks after it stay queued. A timeline that never
	 * empties, such as a timer that re-arms itself, panics with a
	 * `nun/RunawayTimeline` issue once {@linkcode VIRTUAL_TASK_LIMIT} tasks
	 * have run, leaving the next one queued; drive it with
	 * {@linkcode advanceBy} instead.
	 */
	run(): void {
		this.#drain({ until: Number.POSITIVE_INFINITY, drive: "run" });
	}

	/**
	 * Moves the clock forward by `ms`, synchronously: runs every task due at
	 * or before `now() + ms`, in order and each at its own time, including
	 * the tasks they schedule within the span, then sets the clock to
	 * `now() + ms`, even if nothing was due. A task due later stays pending,
	 * so a timer that re-arms itself runs once per period in the span and
	 * stops. A task that throws propagates with the clock at its time, and
	 * the tasks after it stay queued.
	 *
	 * @param ms How far to move the clock, in milliseconds: finite and not
	 *   negative, or a panic with a `nun/InvalidAdvance` issue
	 *
	 * @example
	 * ```ts
	 * import { assertEquals } from "@std/assert";
	 * import { type Scheduler, VirtualScheduler } from "@sekhmet/nun/scheduler";
	 *
	 * // A collector that flushes every 30 ms, forever
	 * const every = (scheduler: Scheduler, flush: () => void): void => {
	 * 	scheduler.schedule({
	 * 		work: () => {
	 * 			flush();
	 * 			every(scheduler, flush);
	 * 		},
	 * 		delay: 30,
	 * 	});
	 * };
	 *
	 * const scheduler = new VirtualScheduler();
	 * const flushes: number[] = [];
	 * every(scheduler, () => void flushes.push(scheduler.now()));
	 *
	 * scheduler.advanceBy(100);
	 * assertEquals(flushes, [30, 60, 90]);
	 * assertEquals(scheduler.now(), 100);
	 * assertEquals(scheduler.pending(), [120]);
	 * ```
	 */
	advanceBy(ms: number): void {
		const until = this.#target({ ms, drive: "advanceBy" });
		this.#drain({ until, drive: "advanceBy" });
		this.#clock = until;
	}

	/**
	 * Runs every queued task, and every task they queue, as {@linkcode run}
	 * does, but lets the promise continuations they wake run first: it
	 * waits one turn before the first task and after each one. Code that
	 * `await`s a timer then reads the time it woke at, and a timer scheduled
	 * after an `await` joins the queue before the drive looks at it again.
	 * Only the virtual clock moves; each turn is the scheduler's
	 * {@linkcode Turn}, by default one real macrotask
	 * ({@linkcode defineMacrotaskTurn}). A task that throws rejects it, and the
	 * tasks after it stay queued; a timeline that never empties rejects with
	 * a `nun/RunawayTimeline` panic once {@linkcode VIRTUAL_TASK_LIMIT}
	 * tasks have run.
	 *
	 * @returns A promise that resolves once nothing is queued and every
	 *   continuation the tasks woke has run
	 *
	 * @example
	 * ```ts
	 * import { assertEquals } from "@std/assert";
	 * import { VirtualScheduler } from "@sekhmet/nun/scheduler";
	 *
	 * const scheduler = new VirtualScheduler();
	 * const sleep = (delay: number): Promise<void> => {
	 * 	return new Promise((resolve) => {
	 * 		scheduler.schedule({ work: () => resolve(), delay });
	 * 	});
	 * };
	 * const woke = (async () => {
	 * 	await sleep(30);
	 * 	return scheduler.now();
	 * })();
	 * scheduler.schedule({ work: () => {}, delay: 100 });
	 *
	 * await scheduler.runAsync();
	 * assertEquals(await woke, 30);
	 * assertEquals(scheduler.now(), 100);
	 * ```
	 */
	async runAsync(): Promise<void> {
		await this.#drainAsync({
			until: Number.POSITIVE_INFINITY,
			drive: "runAsync",
		});
	}

	/**
	 * Moves the clock forward by `ms` as {@linkcode advanceBy} does, but
	 * lets promise continuations run between tasks, as {@linkcode runAsync}
	 * does: one turn before the first task and after each one.
	 * Once nothing is due within the span, it sets the clock to
	 * `now() + ms`, even if nothing was due. A timer that re-arms itself
	 * stops at the end of the span, so this is the drive for async code on
	 * periodic timers.
	 *
	 * @param ms How far to move the clock, in milliseconds: finite and not
	 *   negative, or a rejection with a `nun/InvalidAdvance` panic
	 * @returns A promise that resolves once the clock is at the end of the
	 *   span and every continuation the tasks woke has run
	 *
	 * @example
	 * ```ts
	 * import { assertEquals } from "@std/assert";
	 * import { VirtualScheduler } from "@sekhmet/nun/scheduler";
	 *
	 * const scheduler = new VirtualScheduler();
	 * const sleep = (delay: number): Promise<void> => {
	 * 	return new Promise((resolve) => {
	 * 		scheduler.schedule({ work: () => resolve(), delay });
	 * 	});
	 * };
	 * // An exporter that sleeps, then ships, forever
	 * const shipped: number[] = [];
	 * void (async () => {
	 * 	while (true) {
	 * 		await sleep(40);
	 * 		shipped.push(scheduler.now());
	 * 	}
	 * })();
	 *
	 * await scheduler.advanceByAsync(100);
	 * assertEquals(shipped, [40, 80]);
	 * assertEquals(scheduler.now(), 100);
	 * ```
	 */
	async advanceByAsync(ms: number): Promise<void> {
		const until = this.#target({ ms, drive: "advanceByAsync" });
		await this.#drainAsync({ until, drive: "advanceByAsync" });
		this.#clock = until;
	}

	/** The time `ms` from now, once `ms` is checked as a span. */
	#target({
		ms,
		drive,
	}: {
		readonly ms: number;
		readonly drive: Drive;
	}): number {
		if (!(Number.isFinite(ms) && ms >= 0)) {
			raiseToPanic(
				issue<InvalidAdvanceInfo>({
					value: { ms },
					code: "nun/InvalidAdvance",
					message:
						"A virtual scheduler advances by a finite, non-negative number of milliseconds.",
				}),
				{ message: `${drive} got ${describeThrown(ms)} ms` },
			);
		}
		return this.#clock + ms;
	}

	/**
	 * Takes the next task due at or before `until`, spending one of the
	 * drive's budget on it; past the budget it panics, leaving it queued.
	 */
	#takeDue({
		until,
		budget,
	}: {
		readonly until: number;
		readonly budget: TaskBudget;
	}): Entry | undefined {
		const head = this.#queue[0];
		if (head === undefined || head.at > until) {
			return undefined;
		}
		budget.spend();
		this.#queue.shift();
		return head;
	}

	/** Runs the tasks due by `until`, synchronously. */
	#drain({ until, drive }: DriveParams): void {
		const budget = taskBudget({ drive, now: () => this.#clock });
		for (
			let entry = this.#takeDue({ until, budget });
			entry !== undefined;
			entry = this.#takeDue({ until, budget })
		) {
			this.#clock = entry.at;
			entry.work();
		}
	}

	/** Runs the tasks due by `until`, with a turn before each and after the last. */
	async #drainAsync({ until, drive }: DriveParams): Promise<void> {
		const budget = taskBudget({ drive, now: () => this.#clock });
		await this.#turn();
		for (
			let entry = this.#takeDue({ until, budget });
			entry !== undefined;
			entry = this.#takeDue({ until, budget })
		) {
			this.#clock = entry.at;
			entry.work();
			await this.#turn();
		}
	}
}

/** The name of one of a virtual scheduler's drives, for panic messages. */
type Drive = "run" | "advanceBy" | "runAsync" | "advanceByAsync";

/** Which drive is running, and the latest due time it runs tasks up to. */
interface DriveParams {
	readonly until: number;
	readonly drive: Drive;
}

/** Counts one drive's tasks against {@linkcode VIRTUAL_TASK_LIMIT}. */
interface TaskBudget {
	/** Counts a task about to run, or panics if the drive has run its limit. */
	spend(): void;
}

/** The facts of a `nun/RunawayTimeline` issue: the limit, and when it was hit. */
interface RunawayTimelineInfo {
	readonly limit: number;
	readonly now: number;
}

/** The facts of a `nun/InvalidAdvance` issue: the span given. */
interface InvalidAdvanceInfo {
	readonly ms: number;
}

/** A budget of {@linkcode VIRTUAL_TASK_LIMIT} tasks for one drive. */
function taskBudget({
	drive,
	now,
}: {
	readonly drive: Drive;
	readonly now: () => number;
}): TaskBudget {
	let spent = 0;
	return {
		spend: () => {
			if (spent < VIRTUAL_TASK_LIMIT) {
				spent++;
				return;
			}
			raiseToPanic(
				issue<RunawayTimelineInfo>({
					value: { limit: VIRTUAL_TASK_LIMIT, now: now() },
					code: "nun/RunawayTimeline",
					message:
						"A virtual scheduler's drive ran its task limit with tasks still due.",
					hint: "A timer that re-arms itself never lets the queue empty: drive it with advanceBy or advanceByAsync, which stop at a time.",
				}),
				{
					message: `${drive} ran ${VIRTUAL_TASK_LIMIT} tasks by ${describeThrown(now())} ms with tasks still due`,
				},
			);
		},
	};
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
