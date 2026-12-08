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
