import * as miniEnum from "@sekhmet/enum/core/mini";
import { readIssue } from "@sekhmet/issue/issue";
import { Panic } from "@sekhmet/panic";
import { assertEquals, assertThrows } from "@std/assert";
import { Scheduler, type TurnReason } from "./scheduler.ts";

Deno.test("scheduler state is Idle on construction", () => {
	// Given: a newly created scheduler
	const scheduler = new Scheduler({ schedule: (runStep) => runStep() });

	// When: we inspect its state
	const { state } = scheduler;

	// Then: the state should be Idle
	assertEquals(
		miniEnum.unionKinds(state),
		"Idle",
		"a new scheduler should be Idle",
	);
});

Deno.test("scheduler runs a single task synchronously", () => {
	// Given: a synchronous scheduler and a counter
	let ran = 0;
	const scheduler = new Scheduler({ schedule: (runStep) => runStep() });

	// When: a single task is enqueued
	scheduler.run(() => {
		ran++;
	});

	// Then: the task runs immediately (sync scheduler)
	assertEquals(
		ran,
		1,
		"a sync scheduler should run an enqueued task once, before run() returns",
	);
});

Deno.test("scheduler state returns to Idle after synchronous drain", () => {
	// Given: a synchronous scheduler
	const scheduler = new Scheduler({ schedule: (runStep) => runStep() });

	// When: a task is enqueued and completes
	scheduler.run(() => {});

	// Then: state should be Idle again
	assertEquals(
		miniEnum.unionKinds(scheduler.state),
		"Idle",
		"a scheduler should return to Idle once its queue drains",
	);
});

Deno.test("scheduler state is Running when observed from within a task", () => {
	// Given: a synchronous scheduler
	const scheduler = new Scheduler({ schedule: (runStep) => runStep() });
	let stateWhileRunning: string | undefined;

	// When: a task checks the scheduler state during execution
	scheduler.run(() => {
		stateWhileRunning = miniEnum.unionKinds(scheduler.state);
	});

	// Then: the state observed from within the task was Running
	assertEquals(
		stateWhileRunning,
		"Running",
		"a scheduler should be Running while one of its tasks runs",
	);
});

Deno.test("scheduler state is Running in a turn continued after a yield", () => {
	// Given: a scheduler that runs one task per turn and queues each later turn
	const pending: (() => void)[] = [];
	const scheduler = new Scheduler({
		schedule: (runStep) => void pending.push(runStep),
		stepBudget: 1,
	});
	const observed: string[] = [];
	const observe = () =>
		void observed.push(miniEnum.unionKinds(scheduler.state));
	scheduler.run(observe);
	scheduler.run(observe);

	// When: the first turn runs, yields, and the second continues
	pending.shift()?.();
	pending.shift()?.();

	// Then: both tasks saw Running, and the scheduler ends Idle
	assertEquals(
		observed,
		["Running", "Running"],
		"a task in a continued turn should see the scheduler Running",
	);

	assertEquals(
		miniEnum.unionKinds(scheduler.state),
		"Idle",
		"the scheduler should end Idle once its queue drains",
	);
});

Deno.test("scheduler runs tasks in FIFO order", () => {
	// Given: a synchronous scheduler and an order-tracking array
	const order: number[] = [];
	const scheduler = new Scheduler({ schedule: (runStep) => runStep() });

	// When: three tasks are enqueued
	scheduler.run(() => {
		order.push(1);
	});
	scheduler.run(() => {
		order.push(2);
	});
	scheduler.run(() => {
		order.push(3);
	});

	// Then: tasks execute in the order they were enqueued
	assertEquals(
		order,
		[1, 2, 3],
		"tasks should run in the order they were enqueued",
	);
});

Deno.test("scheduler handles tasks that enqueue more tasks", () => {
	// Given: a synchronous scheduler
	const results: number[] = [];
	const scheduler = new Scheduler({ schedule: (runStep) => runStep() });

	// When: a task enqueues another task during its own execution
	scheduler.run(() => {
		results.push(1);
		scheduler.run(() => {
			results.push(2);
		});
	});

	// Then: both the parent and child tasks run
	assertEquals(
		results,
		[1, 2],
		"a task enqueued by a running task should run after it",
	);
});

Deno.test("scheduler does not double-schedule when tasks enqueue more tasks", () => {
	// Given: a synchronous scheduler that counts how many times schedule() is called
	let scheduleCalls = 0;
	const scheduler = new Scheduler({
		schedule: (runStep) => {
			scheduleCalls++;
			runStep();
		},
	});

	// When: a task enqueues two more tasks during execution
	scheduler.run(() => {
		scheduler.run(() => {});
		scheduler.run(() => {});
	});

	// Then: schedule() was called twice — once for the seed task, once for the two
	// tasks enqueued during its execution (splice snapshots the queue before running,
	// so inner enqueues land in the next turn, not the current one)
	assertEquals(
		scheduleCalls,
		2,
		"tasks enqueued during a turn should share one next turn, not one each",
	);
});

Deno.test("scheduler uses default step budget and completes all tasks", () => {
	// Given: a synchronous scheduler with no explicit stepBudget (default 128)
	/** More tasks than the default budget of 128 per turn. */
	const TASK_COUNT = 200;

	let count = 0;
	const scheduler = new Scheduler({ schedule: (runStep) => runStep() });

	// When: more tasks than the default budget are enqueued
	for (let i = 0; i < TASK_COUNT; i++) {
		scheduler.run(() => {
			count++;
		});
	}

	// Then: all tasks complete (synchronous scheduler processes across multiple turns)
	assertEquals(
		count,
		TASK_COUNT,
		"every task should run, even past the default budget",
	);
});

Deno.test("scheduler respects step budget with synchronous scheduler", () => {
	// Given: a synchronous scheduler with a budget of 3 and a schedule-call counter
	/** Tasks the scheduler runs per turn. */
	const STEP_BUDGET = 3;

	/** Tasks the seed task enqueues. */
	const TASK_COUNT = 7;

	let scheduleCalls = 0;
	const order: number[] = [];
	const scheduler = new Scheduler({
		schedule: (runStep) => {
			scheduleCalls++;
			runStep();
		},
		stepBudget: STEP_BUDGET,
	});

	// When: 7 tasks are enqueued from within a single initial task
	// (so all 7 are in the queue before the drain begins processing them)
	scheduler.run(() => {
		for (let i = 1; i <= TASK_COUNT; i++) {
			scheduler.run(() => {
				order.push(i);
			});
		}
	});

	// Then: all 7 tasks run in order
	assertEquals(
		order,
		[1, 2, 3, 4, 5, 6, 7],
		"every enqueued task should run, in order",
	);

	// And: splice snapshots the queue at the start of each turn, so the seed task
	// runs alone in turn 1 (budget 3, but only 1 task in queue), enqueuing 7 tasks.
	// turn 1: seed (1 step), turn 2: tasks 1,2,3 (3 steps), turn 3: tasks 4,5,6 (3 steps), turn 4: task 7 (1 step)
	// = 4 schedule calls total
	assertEquals(
		scheduleCalls,
		4,
		"a budget of 3 should split the seed and its 7 tasks into 4 turns",
	);
});

Deno.test("scheduler does not run tasks until dispatch with async scheduler", async () => {
	// Given: a macrotask scheduler
	/** How long to wait for the scheduled macrotask to fire, in ms. */
	const DISPATCH_WAIT_MS = 10;

	let ran = false;
	const scheduler = new Scheduler({
		schedule: (runStep) => setTimeout(runStep, 0),
	});

	// When: a task is enqueued
	scheduler.run(() => {
		ran = true;
	});

	// Then: the task has NOT run synchronously
	assertEquals(
		ran,
		false,
		"an async scheduler should not run a task before its turn is dispatched",
	);

	// Then: state is Scheduled (waiting for dispatch)
	assertEquals(
		miniEnum.unionKinds(scheduler.state),
		"Scheduled",
		"a scheduler with a turn pending should be Scheduled",
	);

	// When: we wait for the macrotask to fire
	await new Promise<void>((resolve) => setTimeout(resolve, DISPATCH_WAIT_MS));

	// Then: the task has now run
	assertEquals(ran, true, "the task should run once its turn is dispatched");
});

Deno.test("scheduler state is Idle after async drain completes", async () => {
	// Given: a microtask scheduler
	const scheduler = new Scheduler({ schedule: queueMicrotask });

	// When: tasks are enqueued and the microtask queue is flushed
	scheduler.run(() => {});
	scheduler.run(() => {});

	await new Promise<void>((resolve) => queueMicrotask(resolve));
	// Extra flush to ensure drain has completed
	await new Promise<void>((resolve) => queueMicrotask(resolve));

	// Then: state is Idle
	assertEquals(
		miniEnum.unionKinds(scheduler.state),
		"Idle",
		"a scheduler should return to Idle once an async drain completes",
	);
});

Deno.test("scheduler calls the scheduling function without a receiver", () => {
	// Given: a scheduling function that records its `this`
	const receivers: unknown[] = [];
	const scheduler = new Scheduler({
		schedule: function (this: unknown, runStep) {
			receivers.push(this);
			runStep();
		},
	});

	// When: a task is enqueued
	scheduler.run(() => {});

	// Then: it was called as a plain function, as a host function like
	// workerd's queueMicrotask requires
	assertEquals(
		receivers,
		[undefined],
		"the scheduling function should be called without a receiver",
	);
});

Deno.test("scheduler is reusable after a turn fully drains", () => {
	// Given: a synchronous scheduler that has already drained a batch
	const results: string[] = [];
	const scheduler = new Scheduler({ schedule: (runStep) => runStep() });

	// When: a first batch of tasks runs and completes
	scheduler.run(() => {
		results.push("a");
	});
	scheduler.run(() => {
		results.push("b");
	});

	// Then: first batch completed and state is Idle
	assertEquals(results, ["a", "b"], "the first batch should run in order");

	assertEquals(
		miniEnum.unionKinds(scheduler.state),
		"Idle",
		"the scheduler should be Idle after the first batch drains",
	);

	// When: a second batch is enqueued after the first completes
	scheduler.run(() => {
		results.push("c");
	});

	// Then: the second batch also runs correctly
	assertEquals(
		results,
		["a", "b", "c"],
		"a drained scheduler should run a later batch too",
	);
});

Deno.test("scheduler with synchronous schedule does not overflow for large task chains", () => {
	// Given: a synchronous scheduler and a chain of 10,000 tasks (trampoline stress test)
	/** Enough chained tasks to overflow the stack without a trampoline. */
	const TASK_COUNT = 10_000;

	/** Tasks per turn. */
	const STEP_BUDGET = 128;

	let completedTasks = 0;
	const scheduler = new Scheduler({
		schedule: (runStep) => runStep(),
		stepBudget: STEP_BUDGET,
	});

	// When: TASK_COUNT tasks are chained (each enqueues the next)
	function enqueueNext(i: number): void {
		if (i > TASK_COUNT) return;
		scheduler.run(() => {
			completedTasks++;
			enqueueNext(i + 1);
		});
	}
	enqueueNext(1);

	// Then: all tasks complete without a stack overflow
	assertEquals(
		completedTasks,
		TASK_COUNT,
		"every chained task should run without overflowing the stack",
	);
});

Deno.test("scheduler enforces budget across multiple async turns", async () => {
	// Given: a microtask scheduler with a budget of 2
	/** Tasks the scheduler runs per turn. */
	const STEP_BUDGET = 2;

	/** Tasks the seed task enqueues. */
	const TASK_COUNT = 5;

	/** The fewest turns the seed and its tasks need: ceil(6 / 2). */
	const MIN_TURNS = 3;

	/** How long to wait for every pending microtask turn, in ms. */
	const FLUSH_WAIT_MS = 50;

	const order: number[] = [];
	let turnCount = 0;
	const scheduler = new Scheduler({
		schedule: (runStep) => {
			return queueMicrotask(() => {
				turnCount++;
				runStep();
			});
		},
		stepBudget: STEP_BUDGET,
	});

	// When: 5 tasks are enqueued from within a seed task so all 5 are in the queue
	// before the drain begins processing them
	scheduler.run(() => {
		for (let i = 1; i <= TASK_COUNT; i++) {
			scheduler.run(() => {
				order.push(i);
			});
		}
	});

	// Flush all pending microtasks by waiting for several macrotask ticks
	await new Promise<void>((resolve) => setTimeout(resolve, FLUSH_WAIT_MS));

	// Then: all tasks ran in order
	assertEquals(
		order,
		[1, 2, 3, 4, 5],
		"every enqueued task should run, in order",
	);

	// And: the seed + 5 tasks = 6 total, budget 2 per turn:
	// turn 1: seed task + task 1 (2 steps), turn 2: tasks 2,3, turn 3: tasks 4,5
	// = at least ceil(6/2) = 3 turns
	assertEquals(
		turnCount >= MIN_TURNS,
		true,
		"a budget of 2 should spread six tasks over at least three turns",
	);
});

Deno.test("schedule context has correct turnIndex on each call", () => {
	// Given: a synchronous scheduler that records turnIndex from each context
	const turnIndices: number[] = [];
	const scheduler = new Scheduler({
		schedule: (runStep, context) => {
			turnIndices.push(context.turnIndex);
			runStep();
		},
		stepBudget: 1,
	});

	// When: 3 tasks are enqueued from a seed task (budget 1 forces a new turn per task)
	scheduler.run(() => {
		scheduler.run(() => {});
		scheduler.run(() => {});
	});

	// Then: turnIndex increments with each scheduling call
	// turn 0: seed task, turn 1: task 1, turn 2: task 2
	assertEquals(
		turnIndices,
		[0, 1, 2],
		"each scheduling call should see the next turn index, from 0",
	);
});

Deno.test("schedule context says why each turn is dispatched", () => {
	// Given: a hand-cranked scheduler that records each turn's reason
	const reasons: TurnReason[] = [];
	const pending: (() => void)[] = [];
	const scheduler = new Scheduler({
		schedule: (runStep, { reason }) => {
			reasons.push(reason);
			pending.push(runStep);
		},
		stepBudget: 1,
	});

	// When: new work reaches it idle, and leaves a task for the next turn
	scheduler.run(() => scheduler.run(() => {}));
	pending.shift()?.();
	pending.shift()?.();

	// When: resumed work reaches it idle
	scheduler.resume(() => {});
	pending.shift()?.();

	// Then: the turns were started, continued and resumed
	assertEquals(
		reasons,
		["Started", "Continued", "Resumed"],
		"a turn's reason should say whether new work, leftover tasks or resumed work dispatched it",
	);
});

Deno.test("a task resumed on a scheduled scheduler joins the pending turn", () => {
	// Given: a hand-cranked scheduler with a started turn pending
	/** Logged by the task that starts new work. */
	const STARTED = "started";

	/** Logged by the task that resumes work. */
	const RESUMED = "resumed";

	const reasons: TurnReason[] = [];
	const pending: (() => void)[] = [];
	const ran: string[] = [];
	const scheduler = new Scheduler({
		schedule: (runStep, { reason }) => {
			reasons.push(reason);
			pending.push(runStep);
		},
	});
	scheduler.run(() => ran.push(STARTED));

	// When: a task is resumed before that turn runs, and the turn runs
	scheduler.resume(() => ran.push(RESUMED));
	pending.shift()?.();

	// Then: the one pending turn ran both, in order
	assertEquals(
		{ reasons, ran },
		{ reasons: ["Started"], ran: [STARTED, RESUMED] },
		"a resumed task should wait in the queue of the turn already scheduled",
	);
});

Deno.test("schedule context reports correct queueDepth", () => {
	// Given: a synchronous scheduler that records queueDepth at dispatch time
	/** A budget large enough to run every queued task in one turn. */
	const STEP_BUDGET = 128;

	const depths: number[] = [];
	const scheduler = new Scheduler({
		schedule: (runStep, context) => {
			depths.push(context.queueDepth);
			runStep();
		},
		stepBudget: STEP_BUDGET,
	});

	// When: 3 tasks are enqueued before the first dispatch fires
	// The seed task enqueues 3 more tasks; all 3 are in the queue when schedule() is first called
	scheduler.run(() => {
		scheduler.run(() => {});
		scheduler.run(() => {});
		scheduler.run(() => {});
	});

	// Then: first dispatch sees queueDepth=1 (just the seed task).
	// splice snapshots 1 task; seed runs and enqueues 3 more. Queue now has 3 items,
	// triggering a second dispatch with queueDepth=3. Budget covers the remaining 3.
	assertEquals(
		depths,
		[1, 3],
		"each dispatch should see how many tasks are queued at that moment",
	);
});

Deno.test("schedule context reports correct stepsLastTurn", () => {
	// Given: a synchronous scheduler with budget 2 that records stepsLastTurn
	/** Tasks the scheduler runs per turn. */
	const STEP_BUDGET = 2;

	const stepsRecorded: number[] = [];
	const scheduler = new Scheduler({
		schedule: (runStep, context) => {
			stepsRecorded.push(context.stepsLastTurn);
			runStep();
		},
		stepBudget: STEP_BUDGET,
	});

	// When: a seed task enqueues 4 more tasks (5 total, budget 2 per turn)
	scheduler.run(() => {
		scheduler.run(() => {});
		scheduler.run(() => {});
		scheduler.run(() => {});
		scheduler.run(() => {});
	});

	// Then: first call has stepsLastTurn=0 (no prior turn).
	// splice snapshots the queue at the start of each turn: seed task is alone in turn 1 (1 step),
	// then its 4 enqueued tasks are processed two per turn (budget=2).
	// second call has stepsLastTurn=1 (only the seed ran in turn 1)
	assertEquals(
		stepsRecorded[0],
		0,
		"the first dispatch should report no steps, having no prior turn",
	);

	assertEquals(
		stepsRecorded[1],
		1,
		"the second dispatch should report the seed's single step",
	);
});

Deno.test("Scheduler panics on an invalid stepBudget", async (t) => {
	// Given: budgets that are neither a positive integer nor Infinity
	/** Refused budgets, whether or not they'd run a task. */
	const REFUSED_BUDGETS: readonly number[] = [
		0,
		-0,
		-1,
		0.5,
		2.5,
		Number.NEGATIVE_INFINITY,
		Number.NaN,
	];

	for (const stepBudget of REFUSED_BUDGETS) {
		await t.step(Object.is(stepBudget, -0) ? "-0" : String(stepBudget), () => {
			// When: a scheduler is built with the budget
			const panic = assertThrows(
				() => new Scheduler({ schedule: (runStep) => runStep(), stepBudget }),
				Panic,
				"a scheduler's stepBudget must be a positive integer or Infinity",
				"an invalid budget should panic",
			);

			// Then: the panic names the mistake
			assertEquals(
				panic.name,
				"Panic (effect/InvalidStepBudget)",
				"the panic should be named after its issue's code",
			);

			assertEquals(
				readIssue(panic.cause)?.value(),
				{ owner: "scheduler", stepBudget },
				"the panic's issue should hold whose budget it is and the budget",
			);
		});
	}
});

Deno.test("Scheduler accepts a positive integer or Infinity as its stepBudget", async (t) => {
	// Given: the least budget, and no limit
	/** Accepted budgets. */
	const ACCEPTED_BUDGETS: readonly number[] = [1, Number.POSITIVE_INFINITY];

	for (const stepBudget of ACCEPTED_BUDGETS) {
		await t.step(String(stepBudget), () => {
			// When: a task enqueues another on a synchronous scheduler
			const scheduler = new Scheduler({
				schedule: (runStep) => runStep(),
				stepBudget,
			});
			const ran: string[] = [];
			scheduler.run(() => {
				ran.push("first");
				scheduler.run(() => void ran.push("second"));
			});

			// Then: both run
			assertEquals(
				ran,
				["first", "second"],
				"an accepted budget should drain the queue",
			);
		});
	}
});
