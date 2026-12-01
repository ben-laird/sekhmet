import { assertEquals } from "@std/assert";
import { FakeTime } from "@std/testing/time";
import { Scheduler } from "./scheduler.ts";
import {
	adaptive,
	batched,
	macrotask,
	microtask,
	sync,
	throttled,
} from "./schedules.ts";

/**
 * Fires fake timers one at a time, flushing microtasks before each, until no
 * timer is pending. Deterministic regardless of real event-loop load.
 */
async function settle(time: FakeTime): Promise<void> {
	do {
		await time.runMicrotasks();
	} while (time.next());
}

// ─── sync ────────────────────────────────────────────────────────────────────

Deno.test("sync() runs tasks immediately in the same call stack", () => {
	// Given: a scheduler using sync()
	let ran = false;
	const scheduler = new Scheduler({ schedule: sync() });

	// When: a task is enqueued
	scheduler.run(() => {
		ran = true;
	});

	// Then: the task ran synchronously before run() returned
	assertEquals(ran, true, "sync() should run a task before run() returns");
});

Deno.test("sync() completes 10_000 chained tasks without stack overflow", () => {
	// Given: a sync scheduler and a chain of tasks (trampoline stress test)
	/** Enough chained tasks to overflow the stack without a trampoline. */
	const TASK_COUNT = 10_000;

	/** Tasks per turn. */
	const STEP_BUDGET = 128;

	let count = 0;
	const scheduler = new Scheduler({
		schedule: sync(),
		stepBudget: STEP_BUDGET,
	});

	// When: tasks are chained
	function enqueueNext(i: number): void {
		if (i > TASK_COUNT) return;
		scheduler.run(() => {
			count++;
			enqueueNext(i + 1);
		});
	}
	enqueueNext(1);

	// Then: all tasks complete without error
	assertEquals(
		count,
		TASK_COUNT,
		"sync() should run every chained task without overflowing the stack",
	);
});

// ─── microtask ───────────────────────────────────────────────────────────────

Deno.test("microtask() defers task until microtask queue", async () => {
	// Given: a scheduler using microtask()
	let ran = false;
	const scheduler = new Scheduler({ schedule: microtask() });

	// When: a task is enqueued
	scheduler.run(() => {
		ran = true;
	});

	// Then: the task has NOT run synchronously
	assertEquals(ran, false, "microtask() should not run a task synchronously");

	// When: we flush the microtask queue
	await Promise.resolve();

	// Then: the task has run
	assertEquals(
		ran,
		true,
		"microtask() should run a task once microtasks flush",
	);
});

Deno.test("microtask() runs all tasks after flushing", async () => {
	// Given: a scheduler using microtask() with several tasks
	/** Tasks the seed task enqueues. */
	const TASK_COUNT = 4;

	/** How long to wait for every microtask turn to flush, in ms. */
	const FLUSH_WAIT_MS = 10;

	const results: number[] = [];
	const scheduler = new Scheduler({ schedule: microtask() });

	// When: tasks are enqueued from a seed task
	scheduler.run(() => {
		for (let i = 1; i <= TASK_COUNT; i++) {
			scheduler.run(() => {
				results.push(i);
			});
		}
	});

	// When: we wait for all microtask turns to flush
	await new Promise<void>((resolve) => setTimeout(resolve, FLUSH_WAIT_MS));

	// Then: all tasks ran in order
	assertEquals(
		results,
		[1, 2, 3, 4],
		"microtask() should run every enqueued task, in order",
	);
});

// ─── macrotask ───────────────────────────────────────────────────────────────

Deno.test("macrotask() defers task to macrotask queue", async () => {
	// Given: a scheduler using macrotask()
	/** How long to wait for the macrotask to fire, in ms. */
	const DISPATCH_WAIT_MS = 10;

	let ran = false;
	const scheduler = new Scheduler({ schedule: macrotask() });

	// When: a task is enqueued
	scheduler.run(() => {
		ran = true;
	});

	// Then: the task has NOT run synchronously
	assertEquals(ran, false, "macrotask() should not run a task synchronously");

	// And: it has NOT run after flushing microtasks
	await Promise.resolve();

	assertEquals(
		ran,
		false,
		"macrotask() should not run a task when only microtasks flush",
	);

	// When: we flush the macrotask queue
	await new Promise<void>((resolve) => setTimeout(resolve, DISPATCH_WAIT_MS));

	// Then: the task has run
	assertEquals(ran, true, "macrotask() should run a task in a later macrotask");
});

Deno.test("macrotask() with delay waits at least the specified time", () => {
	// Given: fake timers, and a scheduler using macrotask() with a delay
	/** The schedule's delay before each turn, in ms. */
	const DELAY_MS = 20;

	using time = new FakeTime();
	let ran = false;
	const scheduler = new Scheduler({
		schedule: macrotask({ delay: DELAY_MS }),
	});

	// When: a task is enqueued, and all but the last millisecond passes
	scheduler.run(() => {
		ran = true;
	});
	time.tick(DELAY_MS - 1);

	// Then: the task has not run
	assertEquals(ran, false, "the task should not run before the delay elapses");

	// When: the last millisecond passes
	time.tick(1);

	// Then: the task has run
	assertEquals(ran, true, "the task should run once the delay has elapsed");
});

// ─── adaptive ────────────────────────────────────────────────────────────────

Deno.test("adaptive() uses microtask when queueDepth is at or above busyThreshold", async () => {
	// Given: fake timers, and an adaptive scheduler with busyThreshold=3 and stepBudget=1
	/** The queue depth at which adaptive() switches to microtasks. */
	const BUSY_THRESHOLD = 3;

	/** Tasks the seed task enqueues. */
	const TASK_COUNT = 4;

	using time = new FakeTime();
	const ran: number[] = [];
	const scheduler = new Scheduler({
		schedule: adaptive({ busyThreshold: BUSY_THRESHOLD }),
		stepBudget: 1,
	});

	// When: a seed task is enqueued (queueDepth=1, below the threshold)
	scheduler.run(() => {
		for (let i = 1; i <= TASK_COUNT; i++) {
			scheduler.run(() => {
				ran.push(i);
			});
		}
	});
	await time.runMicrotasks();

	// Then: the seed waits on a macrotask, so nothing ran
	assertEquals(
		ran,
		[],
		"a shallow queue should wait on a macrotask, not a microtask",
	);

	// When: the seed's macrotask fires and enqueues 4 tasks, then microtasks flush
	time.next();
	await time.runMicrotasks();

	// Then: turns dispatched at queueDepth 4 and 3 ran as microtasks, with no timer firing
	assertEquals(
		ran,
		[1, 2],
		"turns dispatched at or above the busy threshold should run as microtasks",
	);

	// When: the remaining shallow-queue turns (queueDepth 2 and 1) get their macrotasks
	await settle(time);

	// Then: every task ran in order
	assertEquals(
		ran,
		[1, 2, 3, 4],
		"the shallow-queue turns should run on later macrotasks, in order",
	);
});

Deno.test("adaptive() uses macrotask when queueDepth is below busyThreshold", async () => {
	// Given: an adaptive scheduler with busyThreshold=10 and only 1 task
	/** A busy threshold well above a single task's queue depth. */
	const BUSY_THRESHOLD = 10;

	/** How long to wait for the macrotask to fire, in ms. */
	const DISPATCH_WAIT_MS = 10;

	let ran = false;
	const scheduler = new Scheduler({
		schedule: adaptive({ busyThreshold: BUSY_THRESHOLD }),
	});

	// When: a single task is enqueued (queueDepth=1 < busyThreshold=10)
	scheduler.run(() => {
		ran = false;
		ran = true;
	});

	// Then: not run synchronously
	assertEquals(ran, false, "adaptive() should not run a task synchronously");

	// And: not run after microtask flush (macrotask was used, not microtask)
	await Promise.resolve();

	assertEquals(
		ran,
		false,
		"a queue below the busy threshold should not run on a microtask",
	);

	// When: we flush the macrotask queue
	await new Promise<void>((resolve) => setTimeout(resolve, DISPATCH_WAIT_MS));

	// Then: task ran
	assertEquals(
		ran,
		true,
		"a queue below the busy threshold should run on a macrotask",
	);
});

// ─── throttled ───────────────────────────────────────────────────────────────

Deno.test("throttled() yields before its first turn, then before every turnsPerTick-th", async () => {
	// Given: fake timers, and a throttled scheduler that yields every 2 turns
	/** Turns between macrotask yields. */
	const TURNS_PER_TICK = 2;

	/** Logged by the task that enqueues the other two, in turn 0. */
	const SEED = "seed";

	/** Logged by the task that runs in turn 1. */
	const FIRST_TASK = "task1";

	/** Logged by the task that runs in turn 2. */
	const SECOND_TASK = "task2";

	/** Logged by the macrotask that is not the scheduler's. */
	const OTHER = "other";

	using time = new FakeTime();
	const callLog: string[] = [];
	const scheduler = new Scheduler({
		schedule: throttled({ turnsPerTick: TURNS_PER_TICK }),
		stepBudget: 1,
	});

	// When: a seed task that enqueues 2 more tasks is enqueued
	scheduler.run(() => {
		callLog.push(SEED);
		scheduler.run(() => {
			callLog.push(FIRST_TASK);
		});
		scheduler.run(() => {
			callLog.push(SECOND_TASK);
		});
	});

	// When: another macrotask is queued behind the scheduler's
	setTimeout(() => {
		callLog.push(OTHER);
	}, 0);

	// Then: turn 0 waits on a macrotask, so the seed has not run yet
	assertEquals(
		callLog,
		[],
		"throttled() should yield a macrotask on turn 0, so the seed has not run",
	);

	// When: every pending timer and microtask has run
	await settle(time);

	// Then: turn 1 followed turn 0 at once, and turn 2 let the other macrotask in
	assertEquals(
		callLog,
		[SEED, FIRST_TASK, OTHER, SECOND_TASK],
		"throttled() should run turns 0 and 1 together, then yield before turn 2",
	);
});

Deno.test("throttled() yields before a burst's first turn, whatever ran before it", async (t) => {
	/** Turns between macrotask yields. */
	const TURNS_PER_TICK = 4;

	for (let turnsBefore = 0; turnsBefore <= TURNS_PER_TICK; turnsBefore++) {
		await t.step(`after ${turnsBefore} turns`, async () => {
			// Given: fake timers, and an idle throttled scheduler that has
			// already run some turns, each a burst of its own
			using time = new FakeTime();
			const scheduler = new Scheduler({
				schedule: throttled({ turnsPerTick: TURNS_PER_TICK }),
				stepBudget: 1,
			});
			for (let turn = 0; turn < turnsBefore; turn++) {
				scheduler.run(() => {});
				await settle(time);
			}

			// When: a task is enqueued, and microtasks flush
			let ran = false;
			scheduler.run(() => {
				ran = true;
			});
			await time.runMicrotasks();

			// Then: it waits on a macrotask
			assertEquals(
				ran,
				false,
				"the first task of a burst should not run before a macrotask",
			);

			// When: the macrotask fires
			time.next();

			// Then: it ran
			assertEquals(ran, true, "the task should run once the macrotask fires");
		});
	}
});

Deno.test("throttled() gives every burst turnsPerTick turns before its next yield", async () => {
	// Given: fake timers, a throttled scheduler that has drained a burst of
	// one turn, and the tasks of a burst of five
	/** Turns between macrotask yields. */
	const TURNS_PER_TICK = 4;

	/** Tasks in the second burst: one more than a tick's worth of turns. */
	const TASK_COUNT = TURNS_PER_TICK + 1;

	using time = new FakeTime();
	const scheduler = new Scheduler({
		schedule: throttled({ turnsPerTick: TURNS_PER_TICK }),
		stepBudget: 1,
	});
	scheduler.run(() => {});
	await settle(time);

	// When: the second burst is enqueued, with another macrotask behind its
	// first, and every timer runs
	let ran = 0;
	for (let task = 0; task < TASK_COUNT; task++) {
		scheduler.run(() => {
			ran++;
		});
	}
	let ranByOtherMacrotask = 0;
	setTimeout(() => {
		ranByOtherMacrotask = ran;
	}, 0);
	await settle(time);

	// Then: a full tick's worth of turns ran before the other macrotask
	assertEquals(
		ranByOtherMacrotask,
		TURNS_PER_TICK,
		"a burst should run turnsPerTick turns per macrotask from its start",
	);

	// Then: the last turn ran after it
	assertEquals(ran, TASK_COUNT, "a later macrotask should run the rest");
});

Deno.test("throttled() completes all tasks", async () => {
	// Given: fake timers, and a throttled scheduler with turnsPerTick=3
	/** Turns between macrotask yields. */
	const TURNS_PER_TICK = 3;

	/** Tasks the seed task enqueues. */
	const TASK_COUNT = 6;

	using time = new FakeTime();
	const results: number[] = [];
	const scheduler = new Scheduler({
		schedule: throttled({ turnsPerTick: TURNS_PER_TICK }),
		stepBudget: 1,
	});

	// When: tasks are enqueued from a seed
	scheduler.run(() => {
		for (let i = 1; i <= TASK_COUNT; i++) {
			scheduler.run(() => {
				results.push(i);
			});
		}
	});

	// When: every pending timer and microtask has run
	await settle(time);

	// Then: all tasks ran in order
	assertEquals(
		results,
		[1, 2, 3, 4, 5, 6],
		"throttled() should run every enqueued task, in order",
	);
});

Deno.test("throttled() yields to macrotask on every Nth turn", async () => {
	// Given: fake timers, and a throttled scheduler with turnsPerTick=3 and stepBudget=1
	/** Turns between macrotask yields. */
	const TURNS_PER_TICK = 3;

	/** Tasks the seed task enqueues, for six turns in all (0–5). */
	const TASK_COUNT = 5;

	using time = new FakeTime();
	// Turns at indices 0, 3, 6, ... → setTimeout (macrotask yield)
	// Turns at indices 1, 2, 4, 5, ... → sync (no yield)
	let macrotaskYields = 0;
	const results: number[] = [];

	const scheduler = new Scheduler({
		schedule: (runStep, { turnIndex }) => {
			if (turnIndex % TURNS_PER_TICK === 0) {
				macrotaskYields++;
				setTimeout(runStep, 0);
			} else {
				runStep();
			}
		},
		stepBudget: 1,
	});

	// When: a seed task enqueues 5 tasks (6 total turns: 0–5)
	scheduler.run(() => {
		for (let i = 1; i <= TASK_COUNT; i++) {
			scheduler.run(() => {
				results.push(i);
			});
		}
	});

	// When: every pending timer and microtask has run
	await settle(time);

	// Then: all tasks ran in order
	assertEquals(
		results,
		[1, 2, 3, 4, 5],
		"every enqueued task should run, in order",
	);

	// And: exactly 2 macrotask yields occurred (turns 0 and 3, out of 0–5)
	assertEquals(
		macrotaskYields,
		2,
		"six turns yielding every third should yield on turns 0 and 3 only",
	);
});

// ─── batched ─────────────────────────────────────────────────────────────────

Deno.test("batched() uses microtask on first call (stepsLastTurn === 0)", async () => {
	// Given: a batched scheduler
	let ran = false;
	const scheduler = new Scheduler({ schedule: batched() });

	// When: a single task is enqueued (first call: stepsLastTurn=0 → microtask)
	scheduler.run(() => {
		ran = true;
	});

	// Then: not run synchronously
	assertEquals(ran, false, "batched() should not run a task synchronously");

	// And: not run after microtask flush yet? No — microtask fires immediately after sync code
	await Promise.resolve();

	// Then: task ran via microtask
	assertEquals(ran, true, "batched() should run its first turn on a microtask");
});

Deno.test("batched() uses microtask when last turn hit the threshold", async () => {
	// Given: fake timers, and a batched scheduler where fullTurnThreshold=2 and stepBudget=2
	/** Steps in a turn that count it as full. */
	const FULL_TURN_THRESHOLD = 2;

	/** Tasks per turn, equal to {@linkcode FULL_TURN_THRESHOLD}. */
	const STEP_BUDGET = 2;

	/** Tasks the seed task enqueues, for two full turns. */
	const TASK_COUNT = 4;

	/** The delay of batched()'s back-off macrotask, in ms. */
	const BACK_OFF_MS = 0;

	using time = new FakeTime();
	const results: number[] = [];
	const scheduler = new Scheduler({
		schedule: batched({ fullTurnThreshold: FULL_TURN_THRESHOLD }),
		stepBudget: STEP_BUDGET,
	});

	// When: a seed task enqueues the tasks, and microtasks flush
	scheduler.run(() => {
		for (let i = 1; i <= TASK_COUNT; i++) {
			scheduler.run(() => {
				results.push(i);
			});
		}
	});

	await time.runMicrotasks();

	// Then: the seed's one-step turn is below the threshold, so the next backs off
	assertEquals(
		results,
		[],
		"a turn after one below the threshold should not run on a microtask",
	);

	// When: the back-off macrotask fires, with no microtask after it
	time.tick(BACK_OFF_MS);

	// Then: one full turn ran, and the next did not start in a timer
	assertEquals(
		results,
		[1, 2],
		"the turn after a full one should not run on a macrotask",
	);

	// When: microtasks flush, with no timer firing
	await time.runMicrotasks();

	// Then: the next turn ran on a microtask
	assertEquals(
		results,
		[1, 2, 3, 4],
		"the turn after a full one should run on a microtask",
	);
});

Deno.test("batched() uses macrotask when last turn ran below threshold", async () => {
	// Given: fake timers, and a batched scheduler with fullTurnThreshold=10
	/** Steps in a turn that count it as full; more than this test runs. */
	const FULL_TURN_THRESHOLD = 10;

	/** The delay of batched()'s back-off macrotask, in ms. */
	const BACK_OFF_MS = 0;

	using time = new FakeTime();
	let ran = false;
	const scheduler = new Scheduler({
		schedule: batched({ fullTurnThreshold: FULL_TURN_THRESHOLD }),
	});

	// When: a seed task enqueues one more task, and microtasks flush
	scheduler.run(() => {
		scheduler.run(() => {
			ran = true;
		});
	});
	await time.runMicrotasks();

	// Then: the seed's one-step turn is over, and the next waits on a macrotask
	assertEquals(
		ran,
		false,
		"a turn after one below the threshold should not run on a microtask",
	);

	// When: the macrotask's delay passes
	time.tick(BACK_OFF_MS);

	// Then: the nested task ran
	assertEquals(
		ran,
		true,
		"a turn after one below the threshold should run on a macrotask with no delay",
	);
});
