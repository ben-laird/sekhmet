/**
 * Task scheduler for cooperative concurrency.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini/exit";
import { issue } from "@sekhmet/issue/issue/mini/core";
import { raiseToPanic } from "@sekhmet/issue/issue/mini/raise";
import { getStructParams } from "@sekhmet/primordials/struct";
import { Idle, type SchedulerState } from "../scheduler-state/main/mod.ts";
import { requireStepBudget } from "../step-budget.ts";

/** The facts of an `effect/SeveralTasksThrew` issue. */
interface SeveralTasksThrewInfo {
	/** Every throw, in the order the tasks ran */
	readonly thrown: readonly unknown[];
}

/**
 * Panics with every throw of one burst of turns, in the order the tasks ran,
 * as the value of an `effect/SeveralTasksThrew` issue. Only the count goes in
 * the panic's message, so building it never reads a thrown value.
 */
function raiseSeveralTasksThrew(thrown: readonly unknown[]): never {
	const info: SeveralTasksThrewInfo = { thrown };

	return raiseToPanic(
		issue({
			code: "effect/SeveralTasksThrew",
			message: "Several scheduled tasks threw.",
			value: info,
		}),
		{ message: `${thrown.length} scheduled tasks threw.` },
	);
}

/**
 * The default maximum number of tasks to execute per scheduler turn
 * before yielding control back to the scheduling function.
 */
const DEFAULT_STEP_BUDGET = 128;

/**
 * Why the scheduler is dispatching a turn, as {@linkcode ScheduleContext.reason}
 * reports it:
 *
 * - `"Started"`: a task from {@linkcode Scheduler.run} reached an `Idle`
 *   scheduler. It is new work, such as a fiber `fork` starts, so a schedule
 *   that runs this turn at once runs the task inside the caller of `run`.
 * - `"Resumed"`: a task from {@linkcode Scheduler.resume} reached an `Idle`
 *   scheduler. It goes on with work the scheduler ran before, such as a fiber
 *   whose `Async` step has resolved.
 * - `"Continued"`: tasks were left in the queue when the last turn ended.
 */
export type TurnReason = "Started" | "Resumed" | "Continued";

/**
 * Contextual information passed to a {@linkcode ScheduleFn} each time it is
 * called. Can be used to make dynamic scheduling decisions.
 */
export interface ScheduleContext {
	/**
	 * The number of tasks waiting in the queue when this scheduling call is made.
	 */
	readonly queueDepth: number;

	/**
	 * The zero-based index of the turn about to be dispatched.
	 * Increments with each call to the scheduling function.
	 */
	readonly turnIndex: number;

	/**
	 * The number of tasks that ran in the most recently completed turn.
	 * Zero on the first scheduling call (no prior turn has run).
	 */
	readonly stepsLastTurn: number;

	/**
	 * Why this turn is dispatched: new work or resumed work reaching an `Idle`
	 * scheduler, or tasks left over from the last turn. See
	 * {@linkcode TurnReason}.
	 */
	readonly reason: TurnReason;
}

/**
 * A function that controls when a unit of scheduled work runs.
 * Receives a `runStep` callback and contextual information about the
 * scheduler's current state, and is responsible for calling `runStep`.
 *
 * @example Synchronous (immediate):
 * ```ts
 * import type { ScheduleFn } from "@sekhmet/effect/scheduler";
 *
 * const syncSchedule: ScheduleFn = (runStep) => runStep();
 * ```
 *
 * @example Microtask queue:
 * ```ts
 * import type { ScheduleFn } from "@sekhmet/effect/scheduler";
 *
 * const microtaskSchedule: ScheduleFn = (runStep) => queueMicrotask(runStep);
 * ```
 *
 * @example Dynamic — microtask when busy, macrotask when idle:
 * ```ts
 * import type { ScheduleFn } from "@sekhmet/effect/scheduler";
 *
 * const adaptiveSchedule: ScheduleFn = (runStep, { queueDepth }) => {
 *   if (queueDepth > 10) {
 *     queueMicrotask(runStep);
 *   } else {
 *     setTimeout(runStep, 0);
 *   }
 * };
 * ```
 */
export type ScheduleFn = (
	runStep: () => void,
	context: ScheduleContext,
) => void;

/**
 * Configuration options for creating a {@linkcode Scheduler}.
 */
export interface SchedulerOptions {
	/**
	 * The scheduling function that controls when each batch of tasks runs.
	 */
	readonly schedule: ScheduleFn;

	/**
	 * Maximum number of tasks to execute per scheduler turn before yielding:
	 * a positive integer, or `Infinity` for no limit. Defaults to 128.
	 *
	 * The {@linkcode Scheduler} constructor panics on any other number.
	 */
	readonly stepBudget?: number;
}

/**
 * A cooperative task scheduler for `() => void` tasks.
 *
 * Tasks enqueued via {@linkcode Scheduler.run} (new work) or
 * {@linkcode Scheduler.resume} (work going on) are executed in FIFO order. A
 * task that throws doesn't stop the others: its throw leaves the scheduler once
 * the turns that run without a yield are over, unchanged if it is the only one,
 * else with the others in one `Panic (effect/SeveralTasksThrew)`, whose cause
 * is an `effect/SeveralTasksThrew` issue with the value `{ thrown }`, every
 * throw in the order the tasks ran.
 * A {@linkcode SchedulerOptions.stepBudget} limits how many tasks run per turn,
 * yielding to the scheduling function between turns. For synchronous scheduling
 * functions, a trampoline prevents call stack overflow by detecting synchronous
 * re-scheduling and looping rather than recursing.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Scheduler } from "@sekhmet/effect/scheduler";
 *
 * const scheduler = new Scheduler({
 *   // Use the context to make dynamic scheduling decisions
 *   schedule: (runStep, { queueDepth }) => {
 *     if (queueDepth > 50) queueMicrotask(runStep);
 *     else setTimeout(runStep, 0);
 *   },
 *   stepBudget: 128,
 * });
 *
 * const ran: string[] = [];
 * scheduler.run(() => ran.push("task 1"));
 * scheduler.run(() => ran.push("task 2"));
 *
 * // Nothing runs until the scheduling function dispatches the turn
 * assertEquals(ran, []);
 * await new Promise((resolve) => setTimeout(resolve, 0));
 * assertEquals(ran, ["task 1", "task 2"]);
 * ```
 */
export class Scheduler {
	readonly #schedule: ScheduleFn;
	readonly #stepBudget: number;
	readonly #queue: Array<() => void>;
	readonly #state: SchedulerState;
	#turnIndex: number;
	#stepsLastTurn: number;

	/**
	 * Creates a new `Scheduler` with the given options.
	 *
	 * Panics unless `stepBudget` is a positive integer or `Infinity`.
	 *
	 * @param options - Configuration for scheduling behaviour and step budget
	 * @throws {Panic} `Panic (effect/InvalidStepBudget)` for any other budget,
	 *   whose cause is an `effect/InvalidStepBudget` issue with the value
	 *   `{ owner: "scheduler", stepBudget }`
	 */
	constructor(options: SchedulerOptions) {
		const stepBudget = options.stepBudget ?? DEFAULT_STEP_BUDGET;
		requireStepBudget({ owner: "scheduler", stepBudget });

		this.#schedule = options.schedule;
		this.#stepBudget = stepBudget;
		this.#queue = [];
		this.#state = Idle();
		this.#turnIndex = 0;
		this.#stepsLastTurn = 0;
	}

	/**
	 * The current execution state of this scheduler.
	 */
	get state(): SchedulerState {
		return this.#state;
	}

	/**
	 * Enqueues a task that starts new work, such as a fiber `fork` starts.
	 *
	 * If the scheduler is `Idle`, transitions to `Scheduled` and dispatches
	 * a drain turn via the scheduling function, with the reason `"Started"`. If
	 * `Running` or `Scheduled`, the task is enqueued and the active drain will
	 * pick it up.
	 *
	 * On a schedule that calls back synchronously, such as `sync()`, the turns
	 * run before `run` returns, and it throws what their tasks threw once the
	 * scheduler is `Idle` or `Scheduled`: one throw unchanged, several as one
	 * `Panic (effect/SeveralTasksThrew)`.
	 *
	 * @param task - The task to run
	 * @throws What its tasks threw, on a schedule that calls back
	 *   synchronously: a single throw unchanged, or a
	 *   `Panic (effect/SeveralTasksThrew)` for several
	 */
	run(task: () => void): void {
		this.#enqueue({ task, reason: "Started" });
	}

	/**
	 * Enqueues a task that goes on with work this scheduler ran before, such as
	 * a fiber resuming once its `Async` step resolves.
	 *
	 * It is {@linkcode Scheduler.run}, except that the turn it dispatches from
	 * `Idle` has the reason `"Resumed"`, so a schedule can let resumed work
	 * carry on where it would make new work wait.
	 *
	 * @param task - The task to run
	 */
	resume(task: () => void): void {
		this.#enqueue({ task, reason: "Resumed" });
	}

	/**
	 * Queues a task, and dispatches a drain turn for the given reason if the
	 * scheduler is `Idle`.
	 */
	#enqueue({
		task,
		reason,
	}: {
		readonly task: () => void;
		readonly reason: TurnReason;
	}): void {
		this.#queue.push(task);

		match(this.#state)({
			Idle: () => {
				getStructParams(this.#state).variant = ["Scheduled"];
				this.#dispatch({ runStep: () => this.#drain(), reason });
			},
			Scheduled: () => {},
			Running: () => {},
		});
	}

	/**
	 * Calls the scheduling function with a context snapshot and a drain callback.
	 * Increments the turn index for each dispatch.
	 */
	#dispatch({
		runStep,
		reason,
	}: {
		readonly runStep: () => void;
		readonly reason: TurnReason;
	}): void {
		const context: ScheduleContext = {
			queueDepth: this.#queue.length,
			turnIndex: this.#turnIndex++,
			stepsLastTurn: this.#stepsLastTurn,
			reason,
		};

		// Called without a receiver: host functions such as workerd's
		// queueMicrotask reject a `this` that is not the global object.
		const schedule = this.#schedule;
		schedule(runStep, context);
	}

	/**
	 * Entry point for each dispatched turn: a burst's first, and every one that
	 * continues after a yield. Sets state to `Running` and starts the turn loop.
	 */
	#drain(): void {
		getStructParams(this.#state).variant = ["Running"];
		this.#runTurns();
	}

	/**
	 * Drives the turn loop. Runs one turn at a time, yielding between turns via
	 * the scheduling function.
	 *
	 * Uses a trampoline to handle synchronous scheduling functions without stack
	 * overflow. When the budget is exhausted, `#dispatch` is called with a
	 * continuation. A `stillInDispatch` flag detects whether the scheduling
	 * function called back synchronously (loop again) or asynchronously (start a
	 * fresh `#drain` from the callback). Stack depth stays O(1).
	 *
	 * What tasks threw is rethrown last, once the state is `Idle` or `Scheduled`
	 * and the next turn dispatched, so a throw can't stop the scheduler.
	 */
	#runTurns(): void {
		const thrown: unknown[] = [];
		while (true) {
			this.#runOneTurn(thrown);

			if (this.#queue.length === 0) {
				getStructParams(this.#state).variant = ["Idle"];
				break;
			}

			// Budget exhausted with tasks remaining — detect sync vs async dispatch.
			let stillInDispatch = true;
			let syncReschedule = false;

			this.#dispatch({
				runStep: () => {
					if (stillInDispatch) {
						syncReschedule = true; // sync: loop again without recursing
					} else {
						this.#drain(); // async: a fresh turn loop, Running again, from the callback
					}
				},
				reason: "Continued",
			});

			stillInDispatch = false;

			if (!syncReschedule) {
				getStructParams(this.#state).variant = ["Scheduled"];
				break;
			}
			// sync: loop continues without recursing
		}
		// One throw keeps its identity, so a boundary still recognizes it
		if (thrown.length > 1) raiseSeveralTasksThrew(thrown);
		if (thrown.length === 1) throw thrown[0];
	}

	/**
	 * Executes one batch of tasks up to the step budget, adding what they throw
	 * to `thrown`. Pure work — no control flow decisions, just state mutation.
	 */
	#runOneTurn(thrown: unknown[]): void {
		const batch = this.#queue.splice(0, this.#stepBudget);
		for (const task of batch) {
			try {
				task();
			} catch (error: unknown) {
				thrown.push(error);
			}
		}
		this.#stepsLastTurn = batch.length;
	}
}
