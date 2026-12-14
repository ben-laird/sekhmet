import { readIssue } from "@sekhmet/issue/issue";
import { Panic } from "@sekhmet/panic";
import { assert, assertEquals, assertRejects, assertThrows } from "@std/assert";
import {
	defineMacrotaskTurn,
	realScheduler,
	type Scheduler,
	VIRTUAL_TASK_LIMIT,
	VirtualScheduler,
} from "./scheduler.ts";

Deno.test("a virtual scheduler runs nothing until run, then everything in time order", () => {
	// Given: tasks scheduled out of order
	const scheduler = new VirtualScheduler();
	const heard: string[] = [];
	scheduler.schedule({ work: () => void heard.push("late"), delay: 30 });
	scheduler.schedule({ work: () => void heard.push("early"), delay: 10 });

	// When: nothing runs, then the scheduler runs
	const before = [...heard];
	scheduler.run();

	// Then: nothing ran before, then each ran at its time, and the clock rests at the last
	assertEquals(before, [], "nothing should run before run");

	assertEquals(heard, ["early", "late"], "everything should run in time order");

	assertEquals(scheduler.now(), 30, "the clock should stop at the last task");
});

Deno.test("tasks due at the same time run in the order they were scheduled", () => {
	// Given: three tasks due at 5
	const scheduler = new VirtualScheduler();
	const heard: number[] = [];
	for (const n of [1, 2, 3]) {
		scheduler.schedule({ work: () => void heard.push(n), delay: 5 });
	}

	// When: it runs
	scheduler.run();

	// Then: they ran first come, first served
	assertEquals(
		heard,
		[1, 2, 3],
		"tasks due together should run in the order they were scheduled",
	);
});

Deno.test("work scheduled while running joins the same timeline", () => {
	// Given: a task that schedules another, relative to its own time
	const scheduler = new VirtualScheduler();
	const times: number[] = [];
	scheduler.schedule({
		work: () => {
			times.push(scheduler.now());
			scheduler.schedule({
				work: () => void times.push(scheduler.now()),
				delay: 15,
			});
		},
		delay: 10,
	});

	// When: it runs
	scheduler.run();

	// Then: the nested task ran at 10 + 15
	assertEquals(
		times,
		[10, 25],
		"work scheduled while running should join the same timeline",
	);
});

Deno.test("canceling a pending task removes it, once", () => {
	// Given: a scheduled task
	const scheduler = new VirtualScheduler();
	const heard: string[] = [];
	const cancel = scheduler.schedule({
		work: () => void heard.push("ran"),
		delay: 10,
	});

	// When: it is canceled twice, then the scheduler runs
	const first = cancel();
	const second = cancel();
	scheduler.run();

	// Then: only the first cancel did anything, and the task never ran
	assertEquals(
		[first, second],
		[true, false],
		"canceling should remove the task, once",
	);

	assertEquals(heard, [], "a canceled task should never run");
});

Deno.test("a delay that is negative or not finite is a panic", () => {
	// Given: both schedulers
	const schedulers: Scheduler[] = [new VirtualScheduler(), realScheduler()];

	// When: each is given bad delays

	// Then: each panics with a nun/InvalidDelay issue, scheduling nothing
	for (const scheduler of schedulers) {
		for (const delay of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
			const panic = assertThrows(
				() => scheduler.schedule({ work: () => {}, delay }),
				Panic,
				"delay",
				"a bad delay should panic, scheduling nothing",
			);

			assertEquals(
				readIssue(panic.cause)?.code(),
				"nun/InvalidDelay",
				"the panic should be caused by a nun/InvalidDelay issue",
			);
		}
	}
});

Deno.test("the real scheduler runs work on the runtime's timers", async () => {
	/** How long the task that runs waits, in ms. */
	const DELAY = 10;

	/** How long the task canceled before it runs would wait, in ms. */
	const NEVER_REACHED = 1_000;

	/** `Date.now`'s granularity, by which a timer can seem to fire early, in ms. */
	const CLOCK_SLACK = 1;

	// Given: the real scheduler, and a task it would run long after the test ends
	const scheduler = realScheduler();
	const start = scheduler.now();
	const cancel = scheduler.schedule({ work: () => {}, delay: NEVER_REACHED });

	// When: another task runs, then the long one is canceled twice
	const ranAt = await new Promise<number>((resolve) => {
		scheduler.schedule({ work: () => resolve(scheduler.now()), delay: DELAY });
	});
	const first = cancel();
	const second = cancel();

	// Then: the task waited its delay, and only the first cancel took
	assert(
		ranAt - start >= DELAY - CLOCK_SLACK,
		"the task should run no earlier than its delay",
	);

	assertEquals(
		first,
		true,
		"canceling a waiting task should report it canceled",
	);

	assertEquals(
		second,
		false,
		"a task already canceled should not be canceled again",
	);
});

Deno.test("an empty virtual scheduler has nothing pending", () => {
	// Given: a virtual scheduler with nothing scheduled
	const scheduler = new VirtualScheduler();

	// When: it is asked what is pending
	const pending = scheduler.pending();

	// Then: nothing is
	assertEquals(pending, [], "an empty scheduler should have nothing pending");
});

Deno.test("pending lists due times in the order run will run them", () => {
	/** The delay of the task scheduled first, which is due last. */
	const LATE = 30;

	/** The delay two tasks share, so scheduling order breaks their tie. */
	const TIED = 10;

	/** The delay of a task due between the tie and the late one. */
	const MIDDLE = 20;

	// Given: tasks scheduled out of order, two of them due together
	const scheduler = new VirtualScheduler();
	const order: string[] = [];
	scheduler.schedule({ work: () => void order.push("late"), delay: LATE });
	scheduler.schedule({ work: () => void order.push("tie 1"), delay: TIED });
	scheduler.schedule({ work: () => void order.push("middle"), delay: MIDDLE });
	scheduler.schedule({ work: () => void order.push("tie 2"), delay: TIED });

	// When: it is asked what is pending
	const pending = scheduler.pending();

	// Then: the due times come in run order, ties side by side
	assertEquals(
		pending,
		[TIED, TIED, MIDDLE, LATE],
		"pending should list due times by time, then by scheduling order",
	);

	// When: it runs
	scheduler.run();

	// Then: the tasks ran in that same order
	assertEquals(
		order,
		["tie 1", "tie 2", "middle", "late"],
		"run should run tasks in the order pending listed them",
	);
});

Deno.test("a canceled task is no longer pending", () => {
	/** The delay of the task that stays. */
	const KEPT = 10;

	/** The delay of the task that is canceled. */
	const CANCELED = 20;

	// Given: two scheduled tasks
	const scheduler = new VirtualScheduler();
	scheduler.schedule({ work: () => {}, delay: KEPT });
	const cancel = scheduler.schedule({ work: () => {}, delay: CANCELED });

	// When: one is canceled
	cancel();

	// Then: only the other is pending
	assertEquals(
		scheduler.pending(),
		[KEPT],
		"a canceled task should not be pending",
	);
});

Deno.test("a task that has run is no longer pending", () => {
	// Given: two scheduled tasks
	const scheduler = new VirtualScheduler();
	scheduler.schedule({ work: () => {}, delay: 10 });
	scheduler.schedule({ work: () => {}, delay: 20 });

	// When: the scheduler runs
	scheduler.run();

	// Then: nothing is pending
	assertEquals(
		scheduler.pending(),
		[],
		"a task that has run should not be pending",
	);
});

Deno.test("work scheduled while running is pending, due from the running task's time", () => {
	/** When the first task runs. */
	const FIRST = 10;

	/** How long after the first task the work it schedules is due. */
	const NESTED = 15;

	// Given: a task that schedules more work, then reads what is pending
	const scheduler = new VirtualScheduler();
	let seen: readonly number[] = [];
	scheduler.schedule({
		work: () => {
			scheduler.schedule({ work: () => {}, delay: NESTED });
			seen = scheduler.pending();
		},
		delay: FIRST,
	});

	// When: it runs
	scheduler.run();

	// Then: the nested work was pending, due at the first task's time plus its delay
	assertEquals(
		seen,
		[FIRST + NESTED],
		"work scheduled while running should be pending",
	);
});

Deno.test("pending is a snapshot, not a live view of the queue", () => {
	/** The delay of the task pending when the snapshot is taken. */
	const BEFORE = 10;

	/** The delay of a task scheduled after the snapshot. */
	const AFTER = 20;

	// Given: a snapshot of one pending task
	const scheduler = new VirtualScheduler();
	scheduler.schedule({ work: () => {}, delay: BEFORE });
	const snapshot = scheduler.pending();

	// When: another task is scheduled
	scheduler.schedule({ work: () => {}, delay: AFTER });

	// Then: the snapshot is unchanged and frozen, and a fresh read sees both
	assertEquals(snapshot, [BEFORE], "a snapshot should not follow the queue");

	assertEquals(
		Object.isFrozen(snapshot),
		true,
		"a snapshot should be read-only",
	);

	assertEquals(
		scheduler.pending(),
		[BEFORE, AFTER],
		"a fresh read should see every pending task",
	);
});

/** Sleeps on a scheduler: a promise that resolves once `delay` has passed on it. */
function sleeper(scheduler: Scheduler): (delay: number) => Promise<void> {
	return (delay) => {
		return new Promise((resolve) => {
			scheduler.schedule({ work: () => resolve(), delay });
		});
	};
}

/** Runs `tick` every `period` ms on a scheduler, forever, as a periodic collector does. */
function every({
	scheduler,
	period,
	tick,
}: {
	readonly scheduler: Scheduler;
	readonly period: number;
	readonly tick: () => void;
}): void {
	scheduler.schedule({
		work: () => {
			tick();
			every({ scheduler, period, tick });
		},
		delay: period,
	});
}

Deno.test("advanceBy runs what is due within the span, each at its own time, and leaves the rest", () => {
	/** How far the clock moves. */
	const SPAN = 50;

	// Given: tasks due after, before and at the end of the span
	const scheduler = new VirtualScheduler();
	const heard: string[] = [];
	for (const delay of [70, 20, SPAN]) {
		scheduler.schedule({
			work: () => void heard.push(`${delay}@${scheduler.now()}`),
			delay,
		});
	}

	// When: the clock moves by the span
	scheduler.advanceBy(SPAN);

	// Then: the tasks due by its end ran in order at their own times, and the later one waits
	assertEquals(
		heard,
		["20@20", "50@50"],
		"advanceBy should run the tasks due at or before its end, in order",
	);

	assertEquals(
		scheduler.pending(),
		[70],
		"a task due after the span should stay pending",
	);
});

Deno.test("advanceBy moves the clock to the end of the span even when nothing is due", () => {
	/** How far the clock moves each time. */
	const SPAN = 30;

	// Given: an idle scheduler
	const scheduler = new VirtualScheduler();

	// When: the clock moves twice, then a task is scheduled
	scheduler.advanceBy(SPAN);
	scheduler.advanceBy(SPAN);
	scheduler.schedule({ work: () => {}, delay: SPAN });

	// Then: the clock rests at the sum, and the task is due from there
	assertEquals(scheduler.now(), 2 * SPAN, "the clock should move by each span");

	assertEquals(
		scheduler.pending(),
		[3 * SPAN],
		"a task should be due from the moved clock",
	);
});

Deno.test("advanceBy stops a timer that re-arms itself at the end of the span", () => {
	/** The collector's period. */
	const PERIOD = 30;

	/** How far the clock moves. */
	const SPAN = 100;

	// Given: a collector that ticks every period, forever
	const scheduler = new VirtualScheduler();
	const ticks: number[] = [];
	every({
		scheduler,
		period: PERIOD,
		tick: () => void ticks.push(scheduler.now()),
	});

	// When: the clock moves by the span
	scheduler.advanceBy(SPAN);

	// Then: it ticked once per period in the span, and its next tick waits
	assertEquals(
		ticks,
		[30, 60, 90],
		"the timer should tick within the span only",
	);

	assertEquals(
		scheduler.now(),
		SPAN,
		"the clock should rest at the span's end",
	);

	assertEquals(scheduler.pending(), [120], "the next tick should stay pending");
});

Deno.test("advanceBy(0) runs what is due now", () => {
	// Given: a task due now and one due later
	const scheduler = new VirtualScheduler();
	const heard: string[] = [];
	scheduler.schedule({ work: () => void heard.push("now"), delay: 0 });
	scheduler.schedule({ work: () => void heard.push("later"), delay: 1 });

	// When: the clock moves by nothing
	scheduler.advanceBy(0);

	// Then: only the task due now ran
	assertEquals(
		heard,
		["now"],
		"advanceBy(0) should run only the tasks due now",
	);
});

Deno.test("a task that throws during advanceBy propagates, with the clock at its time", () => {
	/** When the throwing task is due. */
	const THROWS_AT = 10;

	/** When the task after it is due. */
	const AFTER = 20;

	// Given: a throwing task, and one after it within the span
	const scheduler = new VirtualScheduler();
	scheduler.schedule({
		work: () => {
			throw new Error("boom");
		},
		delay: THROWS_AT,
	});
	scheduler.schedule({ work: () => {}, delay: AFTER });

	// When: the clock moves past both

	// Then: the throw propagates, the clock stops at the thrower, and the next task waits
	assertThrows(
		() => scheduler.advanceBy(50),
		Error,
		"boom",
		"a throwing task should propagate out of advanceBy",
	);

	assertEquals(
		scheduler.now(),
		THROWS_AT,
		"the clock should stop at the throwing task",
	);

	assertEquals(
		scheduler.pending(),
		[AFTER],
		"the tasks after it should stay queued",
	);
});

Deno.test("an advance that is negative or not finite is a panic", () => {
	// Given: a virtual scheduler
	const scheduler = new VirtualScheduler();

	// When: it is advanced by bad spans

	// Then: each panics with a nun/InvalidAdvance issue, and the clock stays put
	for (const ms of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
		const panic = assertThrows(
			() => scheduler.advanceBy(ms),
			Panic,
			"advanceBy",
			"a bad span should panic",
		);

		assertEquals(
			readIssue(panic.cause)?.code(),
			"nun/InvalidAdvance",
			"the panic should be caused by a nun/InvalidAdvance issue",
		);
	}

	assertEquals(scheduler.now(), 0, "a bad span should not move the clock");
});

Deno.test("run panics on a timeline that never empties, leaving the next task queued", () => {
	/** The collector's period. */
	const PERIOD = 25;

	// Given: a collector that ticks forever
	const scheduler = new VirtualScheduler();
	let ticks = 0;
	every({ scheduler, period: PERIOD, tick: () => void ticks++ });

	// When: the whole timeline is run

	// Then: it panics with a nun/RunawayTimeline issue at the limit, with the next tick queued
	const panic = assertThrows(
		() => scheduler.run(),
		Panic,
		"run ran",
		"a timeline that never empties should panic",
	);

	assertEquals(
		readIssue(panic.cause)?.code(),
		"nun/RunawayTimeline",
		"the panic should be caused by a nun/RunawayTimeline issue",
	);

	assertEquals(ticks, VIRTUAL_TASK_LIMIT, "run should stop at the task limit");

	assertEquals(
		scheduler.pending(),
		[(VIRTUAL_TASK_LIMIT + 1) * PERIOD],
		"the next tick should stay queued",
	);
});

Deno.test("each advanceBy has a budget of its own", () => {
	// Given: a timer that ticks every millisecond, forever
	const scheduler = new VirtualScheduler();
	let ticks = 0;
	every({ scheduler, period: 1, tick: () => void ticks++ });

	// When: the clock moves by the limit, twice
	scheduler.advanceBy(VIRTUAL_TASK_LIMIT);
	scheduler.advanceBy(VIRTUAL_TASK_LIMIT);

	// Then: every tick ran, twice the limit in all
	assertEquals(
		ticks,
		2 * VIRTUAL_TASK_LIMIT,
		"a long timeline driven in steps should run in full",
	);
});

Deno.test("runAsync lets an await read the time it woke at", async () => {
	/** How long the async work sleeps. */
	const NAP = 30;

	/** When an unrelated timer is due, after the nap. */
	const UNRELATED = 100;

	// Given: async work that sleeps, then reads the clock, and a later unrelated timer
	const scheduler = new VirtualScheduler();
	const sleep = sleeper(scheduler);
	const woke = (async () => {
		await sleep(NAP);
		return scheduler.now();
	})();
	scheduler.schedule({ work: () => {}, delay: UNRELATED });

	// When: the timeline runs, letting continuations settle between tasks
	await scheduler.runAsync();

	// Then: the work read the end of its nap, and the clock went on to the last timer
	assertEquals(
		await woke,
		NAP,
		"the continuation should run at the time it woke",
	);

	assertEquals(
		scheduler.now(),
		UNRELATED,
		"the clock should rest at the last task",
	);
});

Deno.test("run, by contrast, drains every timer before an await's continuation runs", async () => {
	/** How long the async work sleeps. */
	const NAP = 30;

	/** When an unrelated timer is due, after the nap. */
	const UNRELATED = 100;

	// Given: the same async work and unrelated timer
	const scheduler = new VirtualScheduler();
	const sleep = sleeper(scheduler);
	const woke = (async () => {
		await sleep(NAP);
		return scheduler.now();
	})();
	scheduler.schedule({ work: () => {}, delay: UNRELATED });

	// When: the timeline runs synchronously
	scheduler.run();

	// Then: the continuation ran only after run returned, and read the last time
	assertEquals(
		await woke,
		UNRELATED,
		"a synchronous run should finish before any continuation runs",
	);
});

Deno.test("runAsync runs a timer scheduled after an await", async () => {
	/** The delay of the timer the async code schedules. */
	const DELAY = 10;

	// Given: async code that schedules a timer after an await
	const scheduler = new VirtualScheduler();
	const fired: number[] = [];
	void (async () => {
		await Promise.resolve();
		scheduler.schedule({
			work: () => void fired.push(scheduler.now()),
			delay: DELAY,
		});
	})();

	// When: the timeline runs, settling continuations first
	await scheduler.runAsync();

	// Then: the timer ran
	assertEquals(fired, [DELAY], "a timer scheduled after an await should run");
});

Deno.test("advanceByAsync stops async code on a periodic timer at the end of the span", async () => {
	/** How long the exporter sleeps between shipments. */
	const PERIOD = 40;

	/** How far the clock moves. */
	const SPAN = 100;

	// Given: an exporter that sleeps, then ships, forever
	const scheduler = new VirtualScheduler();
	const sleep = sleeper(scheduler);
	const shipped: number[] = [];
	void (async () => {
		while (true) {
			await sleep(PERIOD);
			shipped.push(scheduler.now());
		}
	})();

	// When: the clock moves by the span
	await scheduler.advanceByAsync(SPAN);

	// Then: it shipped at each period in the span, and its next nap waits
	assertEquals(
		shipped,
		[40, 80],
		"the exporter should ship within the span only",
	);

	assertEquals(
		scheduler.now(),
		SPAN,
		"the clock should rest at the span's end",
	);

	assertEquals(scheduler.pending(), [120], "the next nap should stay pending");
});

Deno.test("advanceByAsync moves the clock even when nothing is due", async () => {
	/** How far the clock moves. */
	const SPAN = 75;

	// Given: an idle scheduler
	const scheduler = new VirtualScheduler();

	// When: the clock moves asynchronously
	await scheduler.advanceByAsync(SPAN);

	// Then: it rests at the end of the span
	assertEquals(scheduler.now(), SPAN, "the clock should move by the span");
});

Deno.test("runAsync rejects on a timeline that never empties", async () => {
	// Given: async code that sleeps for nothing, forever
	const scheduler = new VirtualScheduler();
	const sleep = sleeper(scheduler);
	let naps = 0;
	void (async () => {
		while (true) {
			await sleep(0);
			naps++;
		}
	})();

	// When: the whole timeline runs asynchronously
	const panic = await assertRejects(
		() => scheduler.runAsync(),
		Panic,
		"runAsync ran",
		"a timeline that never empties should reject",
	);

	// Then: it rejected with a nun/RunawayTimeline panic at the limit, with the next nap queued
	assertEquals(
		readIssue(panic.cause)?.code(),
		"nun/RunawayTimeline",
		"the rejection should be caused by a nun/RunawayTimeline issue",
	);

	assertEquals(
		naps,
		VIRTUAL_TASK_LIMIT,
		"runAsync should stop at the task limit",
	);

	assertEquals(scheduler.pending(), [0], "the next nap should stay queued");
});

Deno.test("an async drive rejects with a bad span, or with a throwing task", async () => {
	/** When the task after the throwing one is due. */
	const AFTER = 20;

	// Given: a throwing task, and another after it
	const scheduler = new VirtualScheduler();
	scheduler.schedule({
		work: () => {
			throw new Error("boom");
		},
		delay: 10,
	});
	scheduler.schedule({ work: () => {}, delay: AFTER });

	// When: an async drive is given a bad span
	const panic = await assertRejects(
		() => scheduler.advanceByAsync(-1),
		Panic,
		"advanceByAsync",
		"a bad span should reject",
	);

	// Then: it rejected with a nun/InvalidAdvance panic
	assertEquals(
		readIssue(panic.cause)?.code(),
		"nun/InvalidAdvance",
		"the rejection should be caused by a nun/InvalidAdvance issue",
	);

	// When: the timeline runs

	// Then: the throw rejects it, and the task after it stays queued
	await assertRejects(
		() => scheduler.runAsync(),
		Error,
		"boom",
		"a throwing task should reject the drive",
	);

	assertEquals(
		scheduler.pending(),
		[AFTER],
		"the tasks after it should stay queued",
	);
});

/** A turn that counts how often it is taken, then takes the default one. */
function countingTurn(): {
	readonly turn: () => Promise<void>;
	readonly taken: () => number;
} {
	const macrotask = defineMacrotaskTurn();
	let taken = 0;
	return {
		turn: () => {
			taken++;
			return macrotask();
		},
		taken: () => taken,
	};
}

/**
 * Starts async work that wakes only after `depth` awaits, and reads whether
 * it has woken.
 */
function wakesAfter(depth: number): () => boolean {
	let woke = false;
	void (async () => {
		for (let step = 0; step < depth; step++) {
			await Promise.resolve();
		}
		woke = true;
	})();
	return () => woke;
}

Deno.test("a macrotask turn waits out every continuation, however deep its chain of awaits", async () => {
	/** Deeper than any fixed count of `await Promise.resolve()` would cover. */
	const DEPTH = 100;

	// Given: one macrotask turn function, and async work that wakes only
	// after a long chain of awaits
	const turn = defineMacrotaskTurn();
	const first = wakesAfter(DEPTH);

	// When: one turn passes
	await turn();

	// Then: the work has run to its end
	assert(first(), "every continuation should run before the first turn ends");

	// When: more such work starts, and the same function takes a second
	// turn, the way the first one found works
	const second = wakesAfter(DEPTH);
	await turn();

	// Then: that work has run to its end too
	assert(second(), "every continuation should run before a later turn ends");
});

Deno.test("runAsync takes the turn it was built with, before the first task and after each one", async () => {
	/** How many tasks are queued. */
	const TASKS = 2;

	// Given: a scheduler built with a turn that counts, and two tasks
	const { turn, taken } = countingTurn();
	const scheduler = new VirtualScheduler({ turn });
	for (let task = 1; task <= TASKS; task++) {
		scheduler.schedule({ work: () => {}, delay: task });
	}

	// When: the timeline runs asynchronously
	await scheduler.runAsync();

	// Then: it took the given turn once before the tasks and once after each
	assertEquals(
		taken(),
		TASKS + 1,
		"runAsync should take its turn before the first task and after each one",
	);
});

Deno.test("advanceByAsync takes the turn it was built with, for the tasks due in the span", async () => {
	/** How far the clock moves. */
	const SPAN = 50;

	/** The turns around the one task due in the span: one before it, one after. */
	const TURNS = 2;

	// Given: a scheduler built with a turn that counts, a task in the span and one past it
	const { turn, taken } = countingTurn();
	const scheduler = new VirtualScheduler({ turn });
	scheduler.schedule({ work: () => {}, delay: SPAN });
	scheduler.schedule({ work: () => {}, delay: SPAN + 1 });

	// When: the clock steps through the span asynchronously
	await scheduler.advanceByAsync(SPAN);

	// Then: it took the given turn once before the task and once after it, not for the later one
	assertEquals(
		taken(),
		TURNS,
		"advanceByAsync should take its turn before the due task and after it",
	);

	assertEquals(
		scheduler.pending(),
		[SPAN + 1],
		"the task past the span should stay queued",
	);
});

Deno.test("a scheduler built with no turn settles async work on the default macrotask turn", async () => {
	/** How long the async work sleeps. */
	const NAP = 30;

	/** The delay of the timer the async work schedules after its nap. */
	const RETRY = 5;

	/** When an unrelated timer is due, after the nap and the retry. */
	const UNRELATED = 100;

	// Given: options with no turn, async work that reads the clock after a nap, and a timer scheduled after it
	const scheduler = new VirtualScheduler({});
	const sleep = sleeper(scheduler);
	const retried: number[] = [];
	const woke = (async () => {
		await sleep(NAP);
		scheduler.schedule({
			work: () => void retried.push(scheduler.now()),
			delay: RETRY,
		});
		return scheduler.now();
	})();
	scheduler.schedule({ work: () => {}, delay: UNRELATED });

	// When: the timeline runs asynchronously
	await scheduler.runAsync();

	// Then: the work read the time it woke at, and its later timer ran
	assertEquals(
		await woke,
		NAP,
		"the continuation should run at the time it woke",
	);

	assertEquals(
		retried,
		[NAP + RETRY],
		"a timer scheduled after an await should run at its own time",
	);
});
