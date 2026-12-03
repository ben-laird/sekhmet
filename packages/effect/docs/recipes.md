---
kind: how-to
---

# Recipes

Runnable patterns built from the public API. They share a small `run` helper
that forks an effect and resolves with its result:

```ts
import { assertEquals } from "@std/assert";
import type { Effect } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Success } from "@sekhmet/effect/effect";
import type { FiberError } from "@sekhmet/effect/fiber-error";
import { Ok, type Result } from "@sekhmet/enum/result";

function run<T, E>(
	effect: Effect<void, T, E>,
): Promise<Result<T, FiberError<E>>> {
	const runtime = new Runtime({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
	return new Promise((resolve) => fork(runtime, effect).join(resolve));
}

assertEquals(
	await run(Success(1)),
	Ok(1),
	"run should resolve with the fiber's result",
);
```

Each recipe below repeats the imports it needs so it runs on its own. For a
pattern that isn't here, [choose a continuation](./continuations.md) shows how to
write an effect or an operator by hand, and [testing effects](./testing.md) how to
test one.

## Wrap a promise

A promise-returning function becomes an effect whose rejection is a typed
failure. Pass the function, not the promise, so the work starts only when a
fiber runs the effect.

```ts
import { assertEquals } from "@std/assert";
import { Async, Ready } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { Failed } from "@sekhmet/effect/effect-error";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import * as miniResult from "@sekhmet/enum/result/mini";
import * as fiberError from "@sekhmet/effect/fiber-error";
import { Err, Ok, type Result } from "@sekhmet/enum/result";

function fromPromise<T>(start: () => Promise<T>): Effect<void, T, unknown> {
	return new Effect(() =>
		Async((resolve) => {
			start().then(
				(value) => resolve(Ready(miniResult.Ok(value))),
				(reason: unknown) => {
					resolve(Ready(miniResult.Err(Failed(reason))));
				},
			);
		}),
	);
}

const runtime = new Runtime({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});
const run = <T>(effect: Effect<void, T, unknown>) =>
	new Promise<Result<T, fiberError.FiberError<unknown>>>((resolve) =>
		fork(runtime, effect).join(resolve),
	);

assertEquals(
	await run(fromPromise(() => Promise.resolve(3)).map((n) => n * 2)),
	Ok(6),
	"a resolved promise should succeed with its value",
);

// A rejection reaches the fiber as a typed failure
assertEquals(
	await run(fromPromise(() => Promise.reject("offline"))),
	Err(fiberError.Failed("offline")),
	"a rejected promise should fail with its reason as the typed error",
);
```

Cancelling the fiber leaves the promise running. To stop work that takes an
`AbortSignal`, return a cleanup that aborts it, as
[`fromAbortable`](./continuations.md#async-something-outside-will-call-you-back)
does.

## Cancel after a timeout

`cancel` stops a fiber and runs the cleanup of the work it waits on.

```ts
import { assertEquals } from "@std/assert";
import { Async, Ready } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import * as miniResult from "@sekhmet/enum/result/mini";
import { Cancelled, type FiberError } from "@sekhmet/effect/fiber-error";
import { Err, type Result } from "@sekhmet/enum/result";

let timersCleared = 0;
const sleep = (ms: number) =>
	new Effect<void, string, never>(() =>
		Async((resolve) => {
			const timer = setTimeout(() => {
				resolve(Ready(miniResult.Ok("done")));
			}, ms);
			return () => {
				timersCleared++;
				clearTimeout(timer);
			};
		}),
	);

const runtime = new Runtime({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});

const fiber = fork(runtime, sleep(10_000));
const result = new Promise<Result<string, FiberError<never>>>((resolve) =>
	fiber.join(resolve),
);
setTimeout(() => fiber.cancel(), 5);

assertEquals(
	await result,
	Err(Cancelled()),
	"a fiber cancelled before its timer fires should end Cancelled",
);

assertEquals(
	timersCleared,
	1,
	"cancelling should clear the pending timer once",
);
```

## Run two effects concurrently

`zip` runs both on their own fibers and succeeds with both values. If one fails,
the other is cancelled. `zipWith` does the same, and combines the two values
with a function.

```ts
import { assertEquals } from "@std/assert";
import { Async, Ready } from "@sekhmet/effect/continuation";
import { Effect, Failure } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import * as miniResult from "@sekhmet/enum/result/mini";
import { Failed, type FiberError } from "@sekhmet/effect/fiber-error";
import { Err, Ok, type Result } from "@sekhmet/enum/result";

const after = <T>(ms: number, value: T) =>
	new Effect<void, T, string>(() =>
		Async((resolve) => {
			const timer = setTimeout(() => {
				resolve(Ready(miniResult.Ok(value)));
			}, ms);
			return () => clearTimeout(timer);
		}),
	);

const runtime = new Runtime({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});
const run = <T>(effect: Effect<void, T, string>) =>
	new Promise<Result<T, FiberError<string>>>((resolve) =>
		fork(runtime, effect).join(resolve),
	);

assertEquals(
	await run(after(5, "user").zip(after(1, ["post"]))),
	Ok(["user", ["post"]]),
	"zip should succeed with both values, in argument order",
);

// The slow side is cancelled (its timer cleared) when the other fails
assertEquals(
	await run(after(10_000, "user").zip(Failure("posts unavailable"))),
	Err(Failed("posts unavailable")),
	"zip should fail with the first typed failure",
);

// zipWith combines the two values, in argument order, once both have them
assertEquals(
	await run(
		after(5, "user").zipWith({
			other: after(1, ["post"]),
			combine: ([user, posts]) => `${user} has ${posts.length} post`,
		}),
	),
	Ok("user has 1 post"),
	"zipWith should succeed with the combined value",
);
```

## Pass dependencies as input

Effects read their input from the runtime, so the same effect can run against
real or test dependencies. `ask` is an effect that succeeds with its input, to
start from:

```ts
import { assertEquals } from "@std/assert";
import { ask } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Ok } from "@sekhmet/enum/result";

interface Deps {
	now: () => number;
}

const timestamp = ask<Deps>().map((deps) => {
	return new Date(deps.now()).toISOString();
});

const testRuntime = new Runtime<Deps>({
	input: { now: () => 0 },
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});

const results: unknown[] = [];
fork(testRuntime, timestamp).join((result) => results.push(result));

assertEquals(
	results,
	[Ok("1970-01-01T00:00:00.000Z")],
	"the effect should read the clock it is given as input",
);
```

### Give an effect its input, or part of it

`provide` gives an effect its whole input, so that it runs anywhere. `mapInput`
makes the input from another one, such as the part of the app's dependencies that
the effect reads, or a record with one field filled in:

```ts
import { assertEquals } from "@std/assert";
import { ask, type Effect } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Ok } from "@sekhmet/enum/result";

interface Deps {
	readonly now: () => number;
	readonly name: string;
}
interface App {
	readonly deps: Deps;
}

const greet = ask<Deps>().map(({ now, name }) => `${name} at ${now()}`);

const runtime = new Runtime<App>({
	input: { deps: { now: () => 1, name: "Ada" } },
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});

const results: unknown[] = [];
const effects: Effect<App, string, never>[] = [
	// All of it
	greet.provide({ now: () => 2, name: "Grace" }),
	// The part of the app's input that it reads
	greet.mapInput((app: App) => app.deps),
	// One field of it: what is left comes from the next mapInput out
	greet
		.mapInput((rest: Omit<Deps, "name">): Deps => ({ ...rest, name: "Alan" }))
		.mapInput((app: App) => app.deps),
];
for (const effect of effects) {
	fork(runtime, effect).join((result) => results.push(result));
}

assertEquals(
	results,
	[Ok("Grace at 2"), Ok("Ada at 1"), Ok("Alan at 1")],
	"each effect should read the input it was given",
);
```

When making the input takes an effect, `and` runs it first and passes its value on:
`loadDeps.and(greet)`.

## Recover from a typed failure

`orElse` replaces a typed failure with another effect; `mapOr` with a value.
Neither catches thrown exceptions, which reach the fiber as `Panicked`; to fall
back on one, write
[`recoverThrow`](./continuations.md#chained-you-must-see-a-result-first).

```ts
import { assertEquals } from "@std/assert";
import { Failure, Success } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Ok } from "@sekhmet/enum/result";

const runtime = new Runtime({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});

const results: unknown[] = [];
const fromCache = Failure("cache miss");
const cached = fromCache.orElse((reason) => Success(`fetched (${reason})`));
fork(runtime, cached).join((result) => results.push(result));

assertEquals(
	results,
	[Ok("fetched (cache miss)")],
	"orElse should replace the typed failure with the recovery's success",
);
```

## Keep a busy app responsive

With `sync`, a long chain of steps runs before `fork` returns. A yielding
schedule spreads the work over event-loop turns instead; `adaptive` drains a
deep queue in microtasks and yields macrotasks when it is shallow.

```ts
import { adaptive, Scheduler } from "@sekhmet/effect/scheduler";
import { Runtime } from "@sekhmet/effect/runtime";

const runtime = new Runtime({
	input: undefined,
	config: {
		scheduler: new Scheduler({
			schedule: adaptive({ busyThreshold: 32 }),
			stepBudget: 64,
		}),
		fiberConfig: { stepBudget: 256 },
	},
});
```

## Start every burst with a macrotask

Every built-in schedule but `sync` returns from `fork` before the effect runs.
Unless its count calls for a macrotask, `throttled` runs a forked effect on a
microtask, before any timer or I/O callback already waiting. If work you fork
must always wait for the event loop instead, wrap the schedule and send each
`"Started"` turn to `setTimeout`. A
fiber resuming after an `Async` (`"Resumed"`) and the turns of a long burst
(`"Continued"`) still go to `throttled`.

```ts
import { assertEquals } from "@std/assert";
import { Ready } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import {
	Scheduler,
	type ScheduleFn,
	throttled,
} from "@sekhmet/effect/scheduler";
import * as miniResult from "@sekhmet/enum/result/mini";

/** Runs new work on a macrotask, and leaves every other turn to `schedule`. */
function startOnMacrotask(schedule: ScheduleFn): ScheduleFn {
	return (runStep, context) => {
		if (context.reason === "Started") {
			setTimeout(runStep, 0);
		} else {
			schedule(runStep, context);
		}
	};
}

/** Whether a forked effect had run when `fork` returned, and a microtask later. */
interface Seen {
	readonly insideFork: boolean;
	readonly afterMicrotask: boolean;
}

/** Forks an effect, and reports when it ran. */
async function forkAndSee(runtime: Runtime<void>): Promise<Seen> {
	let ran = false;
	const fiber = fork(
		runtime,
		new Effect<void, void, never>(() => {
			ran = true;
			return Ready(miniResult.Ok(undefined));
		}),
	);
	const insideFork = ran;
	await Promise.resolve();
	const afterMicrotask = ran;
	await new Promise<void>((resolve) => fiber.join(() => resolve()));
	return { insideFork, afterMicrotask };
}

/** When the second effect forked on a runtime runs. */
async function secondFork(schedule: ScheduleFn): Promise<Seen> {
	const runtime = new Runtime<void>({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule }) },
	});
	await forkAndSee(runtime); // throttled's first turn yields a macrotask
	return await forkAndSee(runtime);
}

assertEquals(
	await secondFork(throttled()),
	{ insideFork: false, afterMicrotask: true },
	"throttled should run the second forked effect on a microtask, after fork",
);

assertEquals(
	await secondFork(startOnMacrotask(throttled())),
	{ insideFork: false, afterMicrotask: false },
	"the wrapped schedule should wait for a macrotask",
);
```

It isn't built in: a microtask already keeps `fork` from running the effect
inside its caller, which is what matters to code after `fork`, and a macrotask
for every `Started` turn makes one-at-a-time forks about four times slower
([effect decision 14](https://github.com/ben-laird/sekhmet/blob/main/docs/decisions/effect.md#14-a-schedule-knows-why-a-turn-starts-222-296)).
A built-in option may come later; adding one won't break this recipe.
