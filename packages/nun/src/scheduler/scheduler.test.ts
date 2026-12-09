import { readIssue } from "@sekhmet/issue/issue";
import { Panic } from "@sekhmet/panic";
import { assertEquals, assertThrows } from "@std/assert";
import {
	realScheduler,
	type Scheduler,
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

Deno.test("cancelling a pending task removes it, once", () => {
	// Given: a scheduled task
	const scheduler = new VirtualScheduler();
	const heard: string[] = [];
	const cancel = scheduler.schedule({
		work: () => void heard.push("ran"),
		delay: 10,
	});

	// When: it is cancelled twice, then the scheduler runs
	const first = cancel();
	const second = cancel();
	scheduler.run();

	// Then: only the first cancel did anything, and the task never ran
	assertEquals(
		[first, second],
		[true, false],
		"cancelling should remove the task, once",
	);

	assertEquals(heard, [], "a cancelled task should never run");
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
	// Given: the real scheduler
	const scheduler = realScheduler();
	const start = scheduler.now();

	// When: work is scheduled, and another task is scheduled and cancelled
	const cancelled = scheduler.schedule({ work: () => {}, delay: 1_000 });
	const ranAt = await new Promise<number>((resolve) => {
		scheduler.schedule({ work: () => resolve(scheduler.now()), delay: 1 });
	});

	// Then: the work ran no earlier than scheduled, and the cancel took
	assertEquals(
		ranAt >= start,
		true,
		"the task should run no earlier than its delay",
	);

	assertEquals(
		cancelled(),
		true,
		"the cancelled task should be reported cancelled",
	);

	assertEquals(cancelled(), false, "a task that ran should not be cancellable");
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

Deno.test("a cancelled task is no longer pending", () => {
	/** The delay of the task that stays. */
	const KEPT = 10;

	/** The delay of the task that is cancelled. */
	const CANCELLED = 20;

	// Given: two scheduled tasks
	const scheduler = new VirtualScheduler();
	scheduler.schedule({ work: () => {}, delay: KEPT });
	const cancel = scheduler.schedule({ work: () => {}, delay: CANCELLED });

	// When: one is cancelled
	cancel();

	// Then: only the other is pending
	assertEquals(
		scheduler.pending(),
		[KEPT],
		"a cancelled task should not be pending",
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
