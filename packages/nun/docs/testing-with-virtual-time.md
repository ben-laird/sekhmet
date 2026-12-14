---
kind: how-to
---

# Testing with virtual time

How to test code that waits on a timer without waiting: give it a
`VirtualScheduler`, then drive the clock from the test. It assumes you know
that every time-based part of nun takes its `Scheduler` as an argument
(`debounce({ delay, scheduler })`, `stamp({ scheduler })`), so the same
graph runs on `realScheduler()` in the app and on a `VirtualScheduler` in a
test.

Every block on this page is a whole program that runs under
`deno test --doc`.

| You want to test                                  | Drive                | Section                                                           |
| ------------------------------------------------- | -------------------- | ----------------------------------------------------------------- |
| a synchronous graph with a timeline that ends     | `run()`              | [Play the whole timeline](#play-the-whole-timeline)               |
| what has happened by a given time                 | `advanceBy(ms)`      | [Step to a time](#step-to-a-time)                                 |
| a timer that re-arms itself (a periodic job)      | `advanceBy(ms)`      | [Periodic timers](#periodic-timers)                               |
| code that `await`s: `for await`, `await sleep(…)` | `runAsync()`         | [Code that awaits](#code-that-awaits)                             |
| async code on a periodic timer                    | `advanceByAsync(ms)` | [Async code on a periodic timer](#async-code-on-a-periodic-timer) |
| that a release canceled its timer                 | `pending()`          | [What is still queued](#what-is-still-queued)                     |
| anything, and the drive panics                    |                      | [When a drive panics](#when-a-drive-panics)                       |

## How the clock moves

A `VirtualScheduler`'s clock starts at 0 and moves only when a test drives
it. Each drive runs the queued tasks in order of due time, then of
scheduling, and sets the clock to each task's time as it runs it, so a task
reads its own due time from `now()`. A task scheduled while a drive runs
joins the same queue, due from the time of the task that scheduled it.

The drives differ in two ways: how far they go (until the queue is empty, or
up to a time), and whether promise continuations run between tasks.

|                                 | until the queue is empty | up to `now() + ms`         |
| ------------------------------- | ------------------------ | -------------------------- |
| synchronous                     | `run()`                  | `advanceBy(ms)`            |
| continuations run between tasks | `await runAsync()`       | `await advanceByAsync(ms)` |

Start with the synchronous drives: nun's graph is synchronous, so most tests
need nothing more. Reach for an async drive once the code under test
`await`s.

## Play the whole timeline

`run()` drains the queue in one synchronous call. Schedule the inputs as
tasks, run, then assert on what was heard:

```ts
import { assertEquals } from "@std/assert";
import { definePanicRuntime } from "@sekhmet/panic";
import { channel, VirtualScheduler } from "@sekhmet/nun";

const scheduler = new VirtualScheduler();
const { sender, receiver } = channel<string>({ panics: definePanicRuntime() });
const heard: string[] = [];
receiver.debounce({ delay: 40, scheduler }).subscribe((signal) => {
	if (signal.isNext()) {
		heard.push(`${signal.unwrap()}@${scheduler.now()}`);
	}
});

// A burst of keystrokes, then a pause, then one more
for (const [at, text] of [
	[0, "n"],
	[10, "nu"],
	[20, "nun"],
	[100, "nuns"],
] as const) {
	scheduler.schedule({ work: () => void sender.send(text), delay: at });
}

scheduler.run();
assertEquals(heard, ["nun@60", "nuns@140"]);
assertEquals(scheduler.now(), 140);
```

The clock rests at the last task's time. `run()` suits a timeline that ends;
for one that doesn't, see [Periodic timers](#periodic-timers).

## Step to a time

`advanceBy(ms)` runs only what is due at or before `now() + ms`, then sets
the clock there, even when nothing was due. Use it to assert on the state
part-way through a timeline:

```ts
import { assertEquals } from "@std/assert";
import { definePanicRuntime } from "@sekhmet/panic";
import { channel, VirtualScheduler } from "@sekhmet/nun";

const scheduler = new VirtualScheduler();
const { sender, receiver } = channel<string>({ panics: definePanicRuntime() });
const heard: string[] = [];
receiver.debounce({ delay: 40, scheduler }).subscribe((signal) => {
	if (signal.isNext()) {
		heard.push(signal.unwrap());
	}
});

sender.send("draft");
scheduler.advanceBy(39);
assertEquals(heard, [], "one millisecond short of quiet, nothing yet");

scheduler.advanceBy(1);
assertEquals(heard, ["draft"], "quiet for 40 ms, the draft goes out");
assertEquals(scheduler.now(), 40);
```

A task due exactly at the end of the span runs; `advanceBy(0)` runs what is
due now.

## Periodic timers

A job that re-arms itself (a collector that samples every 30 ms, an
exporter that flushes every second) never lets the queue empty, so
`run()` would never finish: it panics instead (see
[When a drive panics](#when-a-drive-panics)). Step it with `advanceBy`,
which stops at the end of the span with the next tick still queued:

```ts
import { assertEquals } from "@std/assert";
import { type Scheduler, VirtualScheduler } from "@sekhmet/nun";

/** Samples every 30 ms, forever. */
function collect({
	scheduler,
	samples,
}: {
	scheduler: Scheduler;
	samples: number[];
}): void {
	scheduler.schedule({
		work: () => {
			samples.push(scheduler.now());
			collect({ scheduler, samples });
		},
		delay: 30,
	});
}

const scheduler = new VirtualScheduler();
const samples: number[] = [];
collect({ scheduler, samples });

scheduler.advanceBy(100);
assertEquals(samples, [30, 60, 90]);
assertEquals(scheduler.pending(), [120], "the next sample is queued");

scheduler.advanceBy(50);
assertEquals(samples, [30, 60, 90, 120, 150]);
```

## Code that awaits

A synchronous drive runs every task before it returns, and a promise
continuation (the code after an `await`, or the body of a `for await`) runs
only after the current synchronous code finishes. So under `run()`, code
that `await`s a timer resumes once the whole timeline has played, and reads
the clock at its end:

```ts
import { assertEquals } from "@std/assert";
import { VirtualScheduler } from "@sekhmet/nun";

const scheduler = new VirtualScheduler();
const sleep = (delay: number): Promise<void> => {
	return new Promise((resolve) => {
		scheduler.schedule({ work: () => resolve(), delay });
	});
};

const woke = (async () => {
	await sleep(30);
	return scheduler.now();
})();
scheduler.schedule({ work: () => {}, delay: 100 });

scheduler.run();
assertEquals(await woke, 100, "not 30: the 100 ms timer ran first");
```

A timer such code schedules after an `await` is missed too: it isn't
queued yet when `run()` looks. `runAsync()` fixes both. It waits a
macrotask turn before the first task and after each one, and the runtime
runs every pending continuation before any macrotask, so each continuation
runs at the time it woke and anything it schedules is queued before the
drive looks again:

```ts
import { assertEquals } from "@std/assert";
import { VirtualScheduler } from "@sekhmet/nun";

const scheduler = new VirtualScheduler();
const sleep = (delay: number): Promise<void> => {
	return new Promise((resolve) => {
		scheduler.schedule({ work: () => resolve(), delay });
	});
};

const woke = (async () => {
	await sleep(30);
	return scheduler.now();
})();
const retried: number[] = [];
void (async () => {
	await sleep(10);
	// Scheduled after an await: run() would miss it
	scheduler.schedule({
		work: () => void retried.push(scheduler.now()),
		delay: 5,
	});
})();
scheduler.schedule({ work: () => {}, delay: 100 });

await scheduler.runAsync();
assertEquals(await woke, 30);
assertEquals(retried, [15]);
```

The same goes for a consumer at nun's async edge: a `for await` loop's body
is a continuation, so drive a graph read with `for await` with
`runAsync()`:

```ts
import { assertEquals } from "@std/assert";
import { definePanicRuntime } from "@sekhmet/panic";
import { channel, VirtualScheduler } from "@sekhmet/nun";

const scheduler = new VirtualScheduler();
const { sender, receiver } = channel<string>({ panics: definePanicRuntime() });
const handled: string[] = [];
const done = (async () => {
	for await (const text of receiver.debounce({ delay: 40, scheduler })) {
		handled.push(`${text}@${scheduler.now()}`);
	}
})();

scheduler.schedule({ work: () => void sender.send("a"), delay: 0 });
scheduler.schedule({ work: () => void sender.send("b"), delay: 100 });
scheduler.schedule({ work: () => sender.close(), delay: 200 });

await scheduler.runAsync();
await done;
assertEquals(handled, ["a@40", "b@140"]);
```

Only the virtual clock moves: a macrotask turn is a message on a
`MessageChannel`, which takes microseconds of real time. On a runtime that
delivers such a message before the continuations have run (workerd), the
turn notices on its first try and waits with `setTimeout(0)` instead,
which workerd doesn't clamp. A continuation
that waits on something outside the scheduler (a real `fetch`, a file, a
real timer) isn't covered: give that dependency a fake that resolves on the
virtual scheduler.

### Supplying your own turn

The turn is passed in, as the clock is: `new VirtualScheduler({ turn })`
takes any `() => Promise<void>`, and a fresh `defineMacrotaskTurn()` is
the default. Make one and wrap it to watch the drive work. A turn has to
let every continuation run before it resolves, so a replacement should
still be a macrotask, not a fixed count of `await Promise.resolve()`:

```ts
import { assertEquals } from "@std/assert";
import { defineMacrotaskTurn, VirtualScheduler } from "@sekhmet/nun";

const macrotask = defineMacrotaskTurn();
let turns = 0;
const scheduler = new VirtualScheduler({
	turn: () => {
		turns++;
		return macrotask();
	},
});
scheduler.schedule({ work: () => {}, delay: 10 });
scheduler.schedule({ work: () => {}, delay: 20 });

await scheduler.runAsync();
assertEquals(turns, 3, "one before the first task, one after each");
```

## Async code on a periodic timer

`advanceByAsync(ms)` is `advanceBy` with `runAsync`'s turns between tasks:
it stops at the end of the span, so it drives async code on a timer that
re-arms itself, such as an exporter that sleeps, then ships, forever:

```ts
import { assertEquals } from "@std/assert";
import { VirtualScheduler } from "@sekhmet/nun";

const scheduler = new VirtualScheduler();
const sleep = (delay: number): Promise<void> => {
	return new Promise((resolve) => {
		scheduler.schedule({ work: () => resolve(), delay });
	});
};

const shipped: number[] = [];
void (async () => {
	while (true) {
		await sleep(40);
		shipped.push(scheduler.now());
	}
})();

await scheduler.advanceByAsync(100);
assertEquals(shipped, [40, 80]);
assertEquals(scheduler.now(), 100);

await scheduler.advanceByAsync(100);
assertEquals(shipped, [40, 80, 120, 160, 200]);
```

## What is still queued

`pending()` lists the due times of the tasks still queued, in the order the
drives will run them, so a test can show that a release canceled its
timer: a closed `debounce` leaves nothing behind.

```ts
import { assertEquals } from "@std/assert";
import { definePanicRuntime } from "@sekhmet/panic";
import { channel, VirtualScheduler } from "@sekhmet/nun";

const scheduler = new VirtualScheduler();
const { sender, receiver } = channel<string>({ panics: definePanicRuntime() });
const debounced = receiver.debounce({ delay: 40, scheduler });
debounced.subscribe(() => {});

sender.send("draft");
assertEquals(scheduler.pending(), [40]);

debounced.close();
assertEquals(scheduler.pending(), [], "closing it canceled its timer");
```

## When a drive panics

- **`nun/RunawayTimeline`**: a drive ran `VIRTUAL_TASK_LIMIT` (10,000) tasks
  and still had tasks due. It is almost always a timer that re-arms itself
  under `run()` or `runAsync()`: switch to `advanceBy` or `advanceByAsync`.
  A timer that re-arms with a delay of 0 never lets time move, so it trips
  the limit under any drive. A timeline meant to be that long is driven in
  steps, since each call has a budget of its own. The task that would have
  gone past the limit stays queued.
- **`nun/InvalidAdvance`**: `advanceBy` or `advanceByAsync` was given a
  span that is negative, `NaN` or infinite.
- **`nun/InvalidDelay`**: `schedule` was given such a delay.
- A task that throws propagates out of a synchronous drive, and rejects an
  async one, with the clock at its time and the tasks after it still
  queued.

The design behind the drives is nun decision R23, in
`docs/decisions/nun.md` at the repository root.
