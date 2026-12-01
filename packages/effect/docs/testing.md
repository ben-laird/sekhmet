---
kind: how-to
---

# Testing effects

How to test an effect: read how it ended, move its time by hand, cancel it, and
control the order its fibers run in. It assumes you have read
[getting started](./getting-started.md).

The examples use `deno test`, with `@std/assert` and `@std/testing`. Each block
is a whole test file, so it repeats the small helper it uses. What the page says
about `deno test` itself was checked on Deno 2.9.

| You want to test                      | Section                                         |
| ------------------------------------- | ----------------------------------------------- |
| what an effect answers                | [The smallest test](#the-smallest-test)         |
| a failure, an exception, a cancel     | [The four endings](#the-four-endings)           |
| code that reads a database or a clock | [Fake dependencies](#fake-dependencies)         |
| code that waits for a timer           | [Timers](#timers)                               |
| code that waits for a request         | [Outside work](#outside-work)                   |
| that a cleanup ran                    | [Cancellation](#cancellation)                   |
| that two things run at once           | [Concurrency](#concurrency)                     |
| the order fibers run in               | [Crank a fiber by hand](#crank-a-fiber-by-hand) |
| that something threw                  | [Panics](#panics)                               |
| an operator you wrote                 | [A custom operator](#a-custom-operator)         |
| anything, and the test hangs          | [When a test hangs](#when-a-test-hangs)         |

## The smallest test

Fork the effect on a `sync()` scheduler, and collect what `join` hands you. On
`sync()` the fiber runs inside `fork`, so an effect that waits for nothing has
ended by the next line:

```ts
import { assertEquals } from "@std/assert";
import { type Effect, Success } from "@sekhmet/effect/effect";
import { type Fiber, fork } from "@sekhmet/effect/fiber";
import type { FiberError } from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Ok, type Result } from "@sekhmet/enum/result";

/** Forks `effect` on a runtime of its own, and collects how it ends. */
function start<I, T, E>({
	effect,
	input,
}: {
	effect: Effect<I, T, E>;
	input: I;
}): { fiber: Fiber<I, T, E>; results: Result<T, FiberError<E>>[] } {
	const runtime = new Runtime<I>({
		input,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
	const results: Result<T, FiberError<E>>[] = [];
	const fiber = fork(runtime, effect);
	fiber.join((result) => results.push(result));
	return { fiber, results };
}

Deno.test("the total adds tax", () => {
	// Given: a price, and the tax on it
	const total = Success(100).map((cents) => cents + 8);

	// When: a fiber runs it
	const { results } = start({ effect: total, input: undefined });

	// Then: it succeeds with both added
	assertEquals(results, [Ok(108)], "the total should be price plus tax");
});
```

Three things in `start` matter:

- **It collects into an array.** The assertion is outside the callback, so it
  always runs. `[]` means the fiber hasn't ended, and can't be mistaken for an
  ending.
- **It expects main values.** `join` hands you a main `Result` of a main
  `FiberError`, and `assertEquals` compares classes: a main `Ok(108)` and a mini
  `Ok(108)` are not equal. Import what you compare with from
  `@sekhmet/enum/result` and `@sekhmet/effect/fiber-error`.
- **It makes a new runtime**, so no test shares a scheduler with another.

### The mistake: asserting inside join

**Known bug:** [#212](https://github.com/ben-laird/sekhmet/issues/212): the throw should
be a panic, reported once through the runtime's panic boundary, with nothing on
`console.error`. The assertion on `console.error` below will change with that.

When a fiber ends and a `join` callback throws, the fiber logs it with
`console.error` and goes on. A failed assertion is a throw like any other, so
this test passes:

```ts
import { assertEquals } from "@std/assert";
import { stub } from "@std/testing/mock";
import { Async } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";

Deno.test("an assertion inside join is only logged", () => {
	// Given: a fiber that waits, and an assertion that can't hold
	using errorLog = stub(console, "error");
	const runtime = new Runtime<void>({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
	const waiting = new Effect<void, number, never>(() => Async(() => {}));
	const fiber = fork(runtime, waiting);
	fiber.join(() => assertEquals(1, 2, "one should be two"));

	// When: the fiber ends
	fiber.cancel();

	// Then: the test is still running, and the failure went to the log
	assertEquals(errorLog.calls.length, 1, "the failure should only be logged");
});
```

Joining a fiber that has already ended is the exception: the callback runs inside
`join`, and its throw reaches the test. Don't count on it. Once the effect has to
wait, the same test checks nothing.

**Known bug:** [#257](https://github.com/ben-laird/sekhmet/issues/257): what happens to
the throw depends on whether the fiber has ended. Which is right isn't decided, and
may be settled with [#212](https://github.com/ben-laird/sekhmet/issues/212).

A callback that never runs is worse, since nothing is logged. That happens when
the fiber hasn't ended by the end of the test, such as one whose
[timer nobody ticked](#the-mistake-no-fake-time-or-a-clock-nobody-moves).

## The four endings

A fiber ends in one of four ways. Assert the whole ending. `Cancelled()` and
`Panicked(bug)` can't tell what the effect's typed error is, so annotate them:
`<never>` fits any.

```ts
import { assert, assertEquals } from "@std/assert";
import { Async } from "@sekhmet/effect/continuation";
import { Effect, Failure, Success } from "@sekhmet/effect/effect";
import { type Fiber, fork } from "@sekhmet/effect/fiber";
import {
	Cancelled,
	Failed,
	type FiberError,
	Panicked,
} from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Err, Ok, type Result } from "@sekhmet/enum/result";

/** Forks `effect` on a runtime of its own, and collects how it ends. */
function start<I, T, E>({
	effect,
	input,
}: {
	effect: Effect<I, T, E>;
	input: I;
}): { fiber: Fiber<I, T, E>; results: Result<T, FiberError<E>>[] } {
	const runtime = new Runtime<I>({
		input,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
	const results: Result<T, FiberError<E>>[] = [];
	const fiber = fork(runtime, effect);
	fiber.join((result) => results.push(result));
	return { fiber, results };
}

Deno.test("a success", () => {
	// Given: an effect that succeeds
	const effect = Success("Ada");

	// When: a fiber runs it
	const { results } = start({ effect, input: undefined });

	// Then: it ends with the value
	assertEquals(results, [Ok("Ada")], "the fiber should succeed");
});

Deno.test("a typed failure", () => {
	// Given: an effect that fails
	const effect = Failure("offline");

	// When: a fiber runs it
	const { results } = start({ effect, input: undefined });

	// Then: it ends with the error
	assertEquals(results, [Err(Failed("offline"))], "the fiber should fail");
});

Deno.test("an exception", () => {
	// Given: an effect whose callback throws
	const bug = new Error("no tax table");
	const effect = Success(100).map((): number => {
		throw bug;
	});

	// When: a fiber runs it
	const { results } = start({ effect, input: undefined });

	// Then: it ends with what was thrown
	assertEquals(results, [Err(Panicked<never>(bug))], "the fiber should panic");
});

Deno.test("a cancel", () => {
	// Given: a fiber that waits for ever
	const effect = new Effect<void, number, never>(() => Async(() => {}));
	const { fiber, results } = start({ effect, input: undefined });

	assertEquals(results, [], "the fiber should still wait");

	// When: it is cancelled
	fiber.cancel();

	// Then: it ends cancelled
	assertEquals(
		results,
		[Err(Cancelled<never>())],
		"the fiber should be cancelled",
	);
});

Deno.test("isErr doesn't say which one", () => {
	// Given: an effect meant to fail with "offline", which has a bug
	const effect = Success("user")
		.map((): string => {
			throw new TypeError("a bug");
		})
		.andThen(() => Failure("offline"));
	// {}

	// When: a fiber runs it
	const { results } = start({ effect, input: undefined });

	// Then: a check for any error passes, though the error is the bug
	assert(results[0]?.isErr(), "a check for any error should pass");

	assert(
		results[0]?.unwrapErr().isPanicked(),
		"the error should be the bug, not the failure",
	);
});
```

The last test is the mistake to avoid: `isErr()` holds for a typed failure, a
cancel and a bug alike.

## Fake dependencies

An effect that reads what it needs from its **input** needs no module patching.
The test passes another input:

```ts
import { assertEquals } from "@std/assert";
import { Ready } from "@sekhmet/effect/continuation";
import { Effect, Failure, Success } from "@sekhmet/effect/effect";
import { type Fiber, fork } from "@sekhmet/effect/fiber";
import { Failed, type FiberError } from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Err, Ok, type Result } from "@sekhmet/enum/result";

interface Deps {
	readonly hour: () => number;
	readonly findName: (id: number) => Effect<unknown, string, string>;
}

/** The code under test: greets the user with this id. */
function greet(id: number): Effect<Deps, string, string> {
	const deps = new Effect<Deps, Deps, never>((input) => Ready(Ok(input)));
	return deps.andThen(({ hour, findName }) => {
		const greeting = hour() < 12 ? "Good morning" : "Hello";
		return findName(id).map((name) => `${greeting}, ${name}`);
	});
}

/** Forks `effect` on a runtime of its own, and collects how it ends. */
function start<I, T, E>({
	effect,
	input,
}: {
	effect: Effect<I, T, E>;
	input: I;
}): { fiber: Fiber<I, T, E>; results: Result<T, FiberError<E>>[] } {
	const runtime = new Runtime<I>({
		input,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
	const results: Result<T, FiberError<E>>[] = [];
	const fiber = fork(runtime, effect);
	fiber.join((result) => results.push(result));
	return { fiber, results };
}

Deno.test("a user is greeted for the time of day", () => {
	/** The user to greet. */
	const USER_ID = 7;

	// Given: a morning, and a lookup that records what it was asked
	const asked: number[] = [];
	const deps: Deps = {
		hour: () => 9,
		findName: (id) => {
			asked.push(id);
			return Success("Ada");
		},
	};

	// When: the user is greeted
	const { results } = start({ effect: greet(USER_ID), input: deps });

	// Then: the greeting fits the hour, and the user was looked up
	assertEquals(
		results,
		[Ok("Good morning, Ada")],
		"a user should be greeted for the time of day",
	);

	assertEquals(asked, [USER_ID], "only that user should be looked up");
});

Deno.test("a lookup that fails fails the greeting", () => {
	// Given: a lookup that fails
	const deps: Deps = { hour: () => 9, findName: () => Failure("offline") };

	// When: a user is greeted
	const { results } = start({ effect: greet(1), input: deps });

	// Then: the greeting fails with the lookup's error
	assertEquals(
		results,
		[Err(Failed("offline"))],
		"the lookup's failure should be the greeting's",
	);
});
```

Type such a dependency as `Effect<unknown, …>`: `Success`, `Failure` and the
[held call](#outside-work) below need no input of their own.

## Timers

Create a `FakeTime` before you fork, and move its clock with `tick`. Nothing
waits for real, and you can look on both sides of the moment:

```ts
import { assertEquals } from "@std/assert";
import { FakeTime } from "@std/testing/time";
import { Async, Ready } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { type Fiber, fork } from "@sekhmet/effect/fiber";
import type { FiberError } from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import {
	macrotask,
	microtask,
	type ScheduleFn,
	Scheduler,
	sync,
} from "@sekhmet/effect/scheduler";
import { Ok, type Result } from "@sekhmet/enum/result";

/** The code under test. */
function sleep(ms: number): Effect<void, string, never> {
	return new Effect<void, string, never>(() => {
		return Async((resolve) => {
			const timer = setTimeout(() => resolve(Ready(Ok("rested"))), ms);
			return () => clearTimeout(timer);
		});
	});
}

/** Forks `effect` on a runtime of its own, and collects how it ends. */
function start<I, T, E>({
	effect,
	input,
	schedule = sync(),
}: {
	effect: Effect<I, T, E>;
	input: I;
	schedule?: ScheduleFn;
}): { fiber: Fiber<I, T, E>; results: Result<T, FiberError<E>>[] } {
	const runtime = new Runtime<I>({
		input,
		config: { scheduler: new Scheduler({ schedule }) },
	});
	const results: Result<T, FiberError<E>>[] = [];
	const fiber = fork(runtime, effect);
	fiber.join((result) => results.push(result));
	return { fiber, results };
}

/** Runs every timer, and the microtasks before each, until none is left. */
async function settle(time: FakeTime): Promise<void> {
	do {
		await time.runMicrotasks();
	} while (time.next());
}

Deno.test("a sleep ends when its time is up, and not before", () => {
	/** How long the sleep lasts, in milliseconds. */
	const SLEEP_MS = 10_000;

	// Given: fake time, and a fiber that sleeps
	using time = new FakeTime();
	const { results } = start({ effect: sleep(SLEEP_MS), input: undefined });

	// When: all but the last millisecond passes
	time.tick(SLEEP_MS - 1);

	// Then: it still sleeps
	assertEquals(results, [], "the sleep should not end early");

	// When: the last one passes
	time.tick(1);

	// Then: it ends
	assertEquals(results, [Ok("rested")], "the sleep should end on time");
});

Deno.test("on microtask(), a tick right after the fork comes too early", async () => {
	/** How long the sleep lasts, in milliseconds. */
	const SLEEP_MS = 300;

	// Given: fake time, and a fiber that hasn't had its first turn
	using time = new FakeTime();
	const { results } = start({
		effect: sleep(SLEEP_MS),
		input: undefined,
		schedule: microtask(),
	});

	// When: the time passes, and only then the microtasks run
	time.tick(SLEEP_MS);
	await time.tickAsync(0);

	// Then: the sleep began after the tick, so it isn't over
	assertEquals(results, [], "the sleep should begin after the tick");

	// When: the time passes again
	await time.tickAsync(SLEEP_MS);

	// Then: it is over
	assertEquals(results, [Ok("rested")], "the sleep should end");
});

for (const schedule of [sync, microtask, macrotask]) {
	Deno.test(`two sleeps in a row end on ${schedule.name}()`, async () => {
		/** How long each sleep lasts, in milliseconds. */
		const SLEEP_MS = 100;

		// Given: fake time, and one sleep after another
		using time = new FakeTime();
		const { results } = start({
			effect: sleep(SLEEP_MS).andThen(() => sleep(SLEEP_MS)),
			input: undefined,
			schedule: schedule(),
		});

		// When: every timer has run
		await settle(time);

		// Then: both sleeps passed
		assertEquals(results, [Ok("rested")], "both sleeps should end");

		assertEquals(
			time.now - time.start,
			2 * SLEEP_MS,
			"each sleep should take its own time",
		);
	});
}
```

On `sync()`, `time.tick(ms)` is enough. On a schedule that yields, the timer
starts in a later turn, so use `settle`, or `await time.tickAsync(ms)` to stop at
a moment. `settle` never returns while a timer keeps starting itself again.

`await time.runAllAsync()` doesn't replace `settle`: on `microtask()` it returns
before the first timer has started, and the fiber still waits.

### The mistake: no fake time, or a clock nobody moves

| The test                                                | What happens                                                                            | With Deno's sanitizers on                       |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------- |
| awaits a ten-second fiber, with no `FakeTime`           | it takes the ten seconds                                                                | the same                                        |
| awaits the fiber under `FakeTime`, and never ticks      | it fails: `Promise resolution is still pending but the event loop has already resolved` | the same                                        |
| asserts inside `join` under `FakeTime`, and never ticks | **it passes**: the callback never runs                                                  | **it still passes**                             |
| creates the `FakeTime` after the fork, on `sync()`      | `tick` does nothing, since the timer is a real one                                      | it fails, if the timer still runs at the end    |
| forks and returns, leaving a real timer running         | **it passes**, and the timer may fire during another test                               | it fails, and so does a test the timer fires in |

The sanitizers are off by default. Turn them on for every test in `deno.json`:

```json
{
	"test": {
		"sanitizeOps": true,
		"sanitizeResources": true
	}
}
```

In a workspace, put that in the root's `deno.json`: tests run from the root
ignore a member's. For one test, pass the options to it instead:
`Deno.test({ sanitizeOps: true, … })`.

A test that leaves a real timer running then fails, with `A timer was started in
this test, but never completed`. Either option reports a timer. Neither sees a
fake timer or a fiber that still waits, so the third row passes all the same:
only an assertion outside the callback finds that one.

## Outside work

Replace a request with a call the test answers when it likes. No network, and no
waiting:

```ts
import { assertEquals } from "@std/assert";
import { Async, Ready } from "@sekhmet/effect/continuation";
import {
	Effect,
	type EffectOutput,
	type EffectResult,
	Success,
} from "@sekhmet/effect/effect";
import * as effectError from "@sekhmet/effect/effect-error";
import { type Fiber, fork } from "@sekhmet/effect/fiber";
import { Failed, type FiberError } from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Err, Ok, type Result } from "@sekhmet/enum/result";

/** A call that stays open until the test answers it. */
interface HeldCall<T, E> {
	readonly effect: Effect<unknown, T, E>;
	readonly answer: (result: EffectResult<T, E>) => void;
}

function heldCall<T, E>(): HeldCall<T, E> {
	const open: ((next: EffectOutput<T, E>) => void)[] = [];
	return {
		effect: new Effect<unknown, T, E>(() => {
			return Async((resolve) => {
				open.push(resolve);
			});
		}),
		answer: (result) => {
			for (const resolve of open.splice(0)) resolve(Ready(result));
		},
	};
}

/** The code under test: a failed request reads as no titles. */
function titles(
	request: Effect<unknown, string[], "offline">,
): Effect<unknown, string, never> {
	return request.map((found) => found.join(", ")).orElse(() => Success("none"));
	// {}
}

/** Forks `effect` on a runtime of its own, and collects how it ends. */
function start<I, T, E>({
	effect,
	input,
}: {
	effect: Effect<I, T, E>;
	input: I;
}): { fiber: Fiber<I, T, E>; results: Result<T, FiberError<E>>[] } {
	const runtime = new Runtime<I>({
		input,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
	const results: Result<T, FiberError<E>>[] = [];
	const fiber = fork(runtime, effect);
	fiber.join((result) => results.push(result));
	return { fiber, results };
}

Deno.test("the titles are joined once the request is answered", () => {
	// Given: a request that hasn't been answered
	const request = heldCall<string[], "offline">();
	const { results } = start({
		effect: titles(request.effect),
		input: undefined,
	});

	assertEquals(results, [], "the fiber should wait for the request");

	// When: it is answered
	request.answer(Ok(["one", "two"]));

	// Then: the titles are joined
	assertEquals(results, [Ok("one, two")], "the titles should be joined");
});

Deno.test("a request that fails reads as no titles", () => {
	// Given: a request that hasn't been answered
	const request = heldCall<string[], "offline">();
	const { results } = start({
		effect: titles(request.effect),
		input: undefined,
	});

	// When: it fails
	request.answer(Err(effectError.Failed("offline")));

	// Then: the fallback is used
	assertEquals(results, [Ok("none")], "a failed request should read as none");
});

/** An effect that waits for a promise. */
function fromPromise<T>(begin: () => Promise<T>): Effect<unknown, T, unknown> {
	return new Effect<unknown, T, unknown>(() => {
		return Async((resolve) => {
			begin().then(
				(value) => resolve(Ready(Ok(value))),
				(reason: unknown) => {
					resolve(Ready(Err(effectError.Failed(reason))));
				},
			);
		});
	});
}

Deno.test("a rejected promise fails the fiber", async () => {
	// Given: a dependency that returns a promise, and rejects it
	const refuse = (): Promise<number> => Promise.reject("refused");

	// When: a fiber waits for it
	const { fiber, results } = start({
		effect: fromPromise(refuse),
		input: undefined,
	});
	await new Promise<void>((resolve) => fiber.join(() => resolve()));

	// Then: the rejection is its typed failure
	assertEquals(
		results,
		[Err(Failed("refused"))],
		"the rejection should be the fiber's typed failure",
	);
});
```

A promise answers in a microtask, even on `sync()`, so the last test waits for the
fiber before it asserts.

A throw inside a timer's callback is outside the fiber, which goes on waiting.
Under `FakeTime` the throw comes out of `time.tick`, into the test.

## Cancellation

Assert on **what the cleanup did**, and cancel while the fiber waits on the
`Async`:

```ts
import { assertEquals } from "@std/assert";
import { Async } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { type Fiber, fork } from "@sekhmet/effect/fiber";
import { Cancelled, type FiberError } from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Err, type Result } from "@sekhmet/enum/result";

/** The code under test: listens until it is cancelled. */
function listen(log: string[]): Effect<void, never, never> {
	return new Effect<void, never, never>(() => {
		return Async(() => {
			log.push("opened");
			return () => log.push("closed");
		});
	});
}

/** Forks `effect` on a runtime of its own, and collects how it ends. */
function start<I, T, E>({
	effect,
	input,
}: {
	effect: Effect<I, T, E>;
	input: I;
}): { fiber: Fiber<I, T, E>; results: Result<T, FiberError<E>>[] } {
	const runtime = new Runtime<I>({
		input,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
	const results: Result<T, FiberError<E>>[] = [];
	const fiber = fork(runtime, effect);
	fiber.join((result) => results.push(result));
	return { fiber, results };
}

Deno.test("cancelling closes the connection, once", () => {
	// Given: a fiber that listens
	const log: string[] = [];
	const { fiber, results } = start({ effect: listen(log), input: undefined });

	assertEquals(log, ["opened"], "the connection should be open");

	// When: it is cancelled, twice
	fiber.cancel();
	fiber.cancel();

	// Then: the connection closed once, and the fiber ended
	assertEquals(log, ["opened", "closed"], "cancelling should close it once");

	assertEquals(
		results,
		[Err(Cancelled<never>())],
		"the fiber should be cancelled",
	);
});
```

### The mistake: asserting only Cancelled

`Cancelled` says that the fiber stopped, and nothing about the cleanup. These two
fibers end `Cancelled`, and neither closes anything:

```ts
import { assertEquals, AssertionError, assertThrows } from "@std/assert";
import { Async } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { type Fiber, fork } from "@sekhmet/effect/fiber";
import { Cancelled, type FiberError } from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import {
	microtask,
	type ScheduleFn,
	Scheduler,
	sync,
} from "@sekhmet/effect/scheduler";
import { Err, type Result } from "@sekhmet/enum/result";

/** Forks `effect` on a runtime of its own, and collects how it ends. */
function start<I, T, E>({
	effect,
	input,
	schedule = sync(),
}: {
	effect: Effect<I, T, E>;
	input: I;
	schedule?: ScheduleFn;
}): { fiber: Fiber<I, T, E>; results: Result<T, FiberError<E>>[] } {
	const runtime = new Runtime<I>({
		input,
		config: { scheduler: new Scheduler({ schedule }) },
	});
	const results: Result<T, FiberError<E>>[] = [];
	const fiber = fork(runtime, effect);
	fiber.join((result) => results.push(result));
	return { fiber, results };
}

Deno.test("an effect with no cleanup ends Cancelled too", () => {
	// Given: an effect whose author forgot the cleanup
	const log: string[] = [];
	const leaky = new Effect<void, never, never>(() => {
		return Async(() => {
			log.push("opened");
		});
	});
	const { fiber, results } = start({ effect: leaky, input: undefined });

	// When: it is cancelled
	fiber.cancel();

	// Then: the weak assertion passes
	assertEquals(
		results,
		[Err(Cancelled<never>())],
		"the fiber should be cancelled",
	);

	// Then: the one on the cleanup fails, as it should
	assertThrows(
		() => assertEquals(log, ["opened", "closed"], "it should be closed"),
		AssertionError,
		"it should be closed",
		"an assertion on the cleanup should find the leak",
	);
});

Deno.test("a fiber cancelled before its first turn runs nothing", async () => {
	// Given: an effect with a cleanup, on a schedule that yields
	const log: string[] = [];
	const listen = new Effect<void, never, never>(() => {
		return Async(() => {
			log.push("opened");
			return () => log.push("closed");
		});
	});
	const { fiber, results } = start({
		effect: listen,
		input: undefined,
		schedule: microtask(),
	});

	// When: it is cancelled at once, and its turn comes
	fiber.cancel();
	await Promise.resolve();

	// Then: it ended Cancelled, and none of its code ran
	assertEquals(
		results,
		[Err(Cancelled<never>())],
		"the fiber should be cancelled",
	);

	assertEquals(log, [], "neither the work nor its cleanup should run");
});
```

The second test is why a cancellation test first asserts that the work started.
[Cancellation and cleanup](./continuations.md#cancellation-and-cleanup) says what
runs on a cancel and what doesn't.

A cleanup that throws fails no test: the fiber logs it with `console.error`.
[Stub that](#panics) to see it.

**Known bug:** [#212](https://github.com/ben-laird/sekhmet/issues/212): it should be
reported once through the runtime's panic boundary, and not on `console.error`.

## Concurrency

A tuple doesn't show that `zip` ran two things at once: one after the other gives
the same tuple. Assert that both had started before either ended. Held calls let
you pick which ends first:

```ts
import { assertEquals } from "@std/assert";
import { Async, Ready } from "@sekhmet/effect/continuation";
import {
	Effect,
	type EffectOutput,
	type EffectResult,
} from "@sekhmet/effect/effect";
import * as effectError from "@sekhmet/effect/effect-error";
import { type Fiber, fork } from "@sekhmet/effect/fiber";
import { Failed, type FiberError } from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Err, Ok, type Result } from "@sekhmet/enum/result";

/** A call that stays open until the test answers it, and logs what happens. */
interface HeldCall<T> {
	readonly effect: Effect<unknown, T, string>;
	readonly answer: (result: EffectResult<T, string>) => void;
}

function heldCall<T>({
	name,
	log,
}: {
	name: string;
	log: string[];
}): HeldCall<T> {
	const open: ((next: EffectOutput<T, string>) => void)[] = [];
	return {
		effect: new Effect<unknown, T, string>(() => {
			return Async((resolve) => {
				log.push(`${name} started`);
				open.push(resolve);
				return () => log.push(`${name} cancelled`);
			});
		}),
		answer: (result) => {
			for (const resolve of open.splice(0)) resolve(Ready(result));
		},
	};
}

/** Forks `effect` on a runtime of its own, and collects how it ends. */
function start<I, T, E>({
	effect,
	input,
}: {
	effect: Effect<I, T, E>;
	input: I;
}): { fiber: Fiber<I, T, E>; results: Result<T, FiberError<E>>[] } {
	const runtime = new Runtime<I>({
		input,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
	const results: Result<T, FiberError<E>>[] = [];
	const fiber = fork(runtime, effect);
	fiber.join((result) => results.push(result));
	return { fiber, results };
}

Deno.test("zip runs both, and keeps the order of its arguments", () => {
	/** What each call answers with. */
	const ANSWERS: [left: string, right: number] = ["Ada", 3];

	// Given: two calls
	const log: string[] = [];
	const user = heldCall<string>({ name: "user", log });
	const posts = heldCall<number>({ name: "posts", log });

	// When: they are zipped
	const { results } = start({
		effect: user.effect.zip(posts.effect),
		input: undefined,
	});

	// Then: both started before either was answered
	assertEquals(
		log,
		["user started", "posts started"],
		"both calls should start at once",
	);

	// When: the second is answered first
	posts.answer(Ok(ANSWERS[1]));

	// Then: zip waits for the other
	assertEquals(results, [], "zip should wait for the other call");

	// When: the first is answered
	user.answer(Ok(ANSWERS[0]));

	// Then: the values are in argument order
	assertEquals(
		results,
		[Ok(ANSWERS)],
		"the tuple should follow the arguments, not the answers",
	);
});

Deno.test("one after the other gives the same tuple, and starts late", () => {
	/** What each call answers with. */
	const ANSWERS: [left: string, right: number] = ["Ada", 3];

	// Given: the same calls, one after the other
	const log: string[] = [];
	const user = heldCall<string>({ name: "user", log });
	const posts = heldCall<number>({ name: "posts", log });
	const inTurn = user.effect.andThen((name) => {
		return posts.effect.map((count): [left: string, right: number] => {
			return [name, count];
		});
	});

	// When: a fiber runs it
	const { results } = start({ effect: inTurn, input: undefined });

	// Then: only the first has started
	assertEquals(log, ["user started"], "the second call should wait");

	// When: both are answered
	user.answer(Ok(ANSWERS[0]));
	posts.answer(Ok(ANSWERS[1]));

	// Then: the tuple is the one zip gave
	assertEquals(
		results,
		[Ok(ANSWERS)],
		"the result alone should not tell them apart",
	);
});

Deno.test("a failure cancels the other call", () => {
	// Given: two calls, zipped
	const log: string[] = [];
	const user = heldCall<string>({ name: "user", log });
	const posts = heldCall<number>({ name: "posts", log });
	const { results } = start({
		effect: user.effect.zip(posts.effect),
		input: undefined,
	});

	// When: one fails
	posts.answer(Err(effectError.Failed("offline")));

	// Then: zip fails, and the other call was cancelled
	assertEquals(results, [Err(Failed("offline"))], "zip should fail");

	assertEquals(
		log,
		["user started", "posts started", "user cancelled"],
		"the other call should be cancelled",
	);
});
```

With timers, the clock shows it too. On `sync()`, two zipped sleeps of 10 and
30 ms have ended after `time.tick(30)`.

To test two fibers of your own, fork both on **one** runtime, so that they share a
scheduler as they do in the app. The next section does.

## Crank a fiber by hand

A schedule function decides when a turn runs. Give the scheduler one that only
keeps the turn, and the test runs turns one by one. With budgets of one, a turn is
one step of one fiber, so you can stop between any two steps:

```ts
import { assert, assertEquals } from "@std/assert";
import { Deferred, Ready } from "@sekhmet/effect/continuation";
import { Effect, type EffectOutput } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler } from "@sekhmet/effect/scheduler";
import { Ok } from "@sekhmet/enum/result";

/** More turns than any test here needs. */
const MAX_TURNS = 1_000;

/** A runtime whose turns run only when the test says so. */
interface HandCranked {
	readonly runtime: Runtime<void>;
	/** Runs one turn; `false` when there was none to run. */
	readonly runTurn: () => boolean;
	/** Runs every turn, and throws if they don't come to an end. */
	readonly runAll: () => void;
}

function handCranked(): HandCranked {
	const turns: (() => void)[] = [];
	const runtime = new Runtime<void>({
		input: undefined,
		config: {
			scheduler: new Scheduler({
				schedule: (runStep) => turns.push(runStep),
				stepBudget: 1, // one fiber per turn
			}),
			fiberConfig: { stepBudget: 1 }, // one step per fiber
		},
	});

	function runTurn(): boolean {
		const turn = turns.shift();
		turn?.();
		return turn !== undefined;
	}

	function runAll(): void {
		for (let turn = 0; turn < MAX_TURNS; turn++) {
			if (!runTurn()) return;
		}
		throw new Error(`still running after ${MAX_TURNS} turns`);
	}

	return { runtime, runTurn, runAll };
}

/** The code under test: logs each number up to `last`. */
function countTo({
	last,
	name,
	log,
}: {
	last: number;
	name: string;
	log: string[];
}): Effect<void, void, never> {
	return new Effect<void, void, never>(() => from(1));

	function from(n: number): EffectOutput<void, never> {
		if (n > last) return Ready(Ok(undefined));
		return Deferred(() => {
			log.push(`${name}${n}`);
			return from(n + 1);
		});
	}
}

Deno.test("two fibers on one scheduler take turns", () => {
	/** How far each fiber counts. */
	const LAST = 2;

	// Given: two counts, on a runtime cranked by hand
	const log: string[] = [];
	const { runtime, runAll } = handCranked();
	fork(runtime, countTo({ last: LAST, name: "a", log }));
	fork(runtime, countTo({ last: LAST, name: "b", log }));

	assertEquals(log, [], "nothing should run before the first turn");

	// When: every turn runs
	runAll();

	// Then: neither waited for the other to finish
	assertEquals(log, ["a1", "b1", "a2", "b2"], "the fibers should alternate");
});

Deno.test("a fiber cancelled between two steps goes no further", () => {
	// Given: a count that has logged its first number
	const log: string[] = [];
	const { runtime, runTurn, runAll } = handCranked();
	const fiber = fork(runtime, countTo({ last: 3, name: "a", log }));
	while (log.length === 0) {
		assert(runTurn(), "the count should log before it runs out of turns");
	}

	// When: it is cancelled, and every turn left runs
	fiber.cancel();
	runAll();

	// Then: the rest of the count never happened
	assertEquals(log, ["a1"], "a cancelled fiber should take no more steps");
});
```

What to assert, and what not to:

- **Assert an order that matters**, such as both fibers making progress before
  either ends.
- **Don't assert how many turns it took.** A `map` adds two steps, which changes
  the count and not the behavior. Crank until something happens, as the second
  test does.
- **Bound the turns**, so that a loop that never ends fails instead of hanging.

## Panics

**Known bug:** [#212](https://github.com/ben-laird/sekhmet/issues/212): a fiber that ends
`Panicked`, and a cleanup that throws, should each be reported once through the
runtime's panic boundary, with nothing on `console.error`. Today nothing reports
the first, and the second is only logged. The last test's assertion on
`console.error` will change with that.

A throw inside an effect doesn't come out of `fork`. It is how the fiber ends, so
`assertThrows` around the fork fails:

```ts
import {
	assert,
	assertEquals,
	AssertionError,
	assertThrows,
} from "@std/assert";
import { stub } from "@std/testing/mock";
import { Async } from "@sekhmet/effect/continuation";
import { Effect, Success } from "@sekhmet/effect/effect";
import { type Fiber, fork } from "@sekhmet/effect/fiber";
import { type FiberError, Panicked } from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Err, type Result } from "@sekhmet/enum/result";

/** Forks `effect` on a runtime of its own, and collects how it ends. */
function start<I, T, E>({
	effect,
	input,
}: {
	effect: Effect<I, T, E>;
	input: I;
}): { fiber: Fiber<I, T, E>; results: Result<T, FiberError<E>>[] } {
	const runtime = new Runtime<I>({
		input,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
	const results: Result<T, FiberError<E>>[] = [];
	const fiber = fork(runtime, effect);
	fiber.join((result) => results.push(result));
	return { fiber, results };
}

Deno.test("a throw ends the fiber, and stays inside it", () => {
	// Given: a callback that throws
	const bug = new Error("no tax table");
	const total = Success(100).map((): number => {
		throw bug;
	});

	// When: a fiber runs it
	const { results } = start({ effect: total, input: undefined });

	// Then: the fiber ended with the object that was thrown
	assertEquals(results, [Err(Panicked<never>(bug))], "the fiber should panic");

	// Then: an assertThrows around the fork would have failed
	assertThrows(
		() => assertThrows(() => start({ effect: total, input: undefined })),
		AssertionError,
		"Expected function to throw",
		"nothing should come out of fork",
	);
});

Deno.test("a throw whose object the test doesn't have", () => {
	// Given: code that throws an error of its own
	const total = Success("not JSON").map((text): unknown => JSON.parse(text));

	// When: a fiber runs it
	const { results } = start({ effect: total, input: undefined });

	// Then: it panicked with an error of that kind
	const thrown = results[0]?.unwrapErr().unwrapPanicked();

	assert(thrown instanceof SyntaxError, "bad JSON should be a SyntaxError");
});

Deno.test("a cleanup's throw goes to console.error", () => {
	// Given: a fiber whose cleanup throws
	const bug = new Error("already closed");
	using errorLog = stub(console, "error");
	const listen = new Effect<void, never, never>(() => {
		return Async(() => {
			return () => {
				throw bug;
			};
		});
	});
	const { fiber } = start({ effect: listen, input: undefined });

	// When: it is cancelled
	fiber.cancel();

	// Then: the throw was logged
	assertEquals(
		errorLog.calls.map((call) => call.args[1]),
		[bug],
		"the cleanup's throw should be logged",
	);
});
```

Compare with the **same** error object. Two errors made on two lines aren't equal,
even with one message, since `assertEquals` compares their stacks.

Today, a test that never reads the result can't see a panic. Assert the ending even when
you came for a side effect.

## A custom operator

An operator decides what to do for each way its work ends, so test each way. Run
them with a step budget of one as well, where every step is in a turn of its own.
This tests the `thenAlways` built in
[choose a continuation](./continuations.md#build-an-operator-step-by-step). A
continuation takes a mini result or a main one: `thenAlways` builds mini ones, as
that page does, and what `join` hands the test is main either way:

```ts
import { assertEquals } from "@std/assert";
import { Async, Chained, Ready } from "@sekhmet/effect/continuation";
import { Effect, Failure, Success } from "@sekhmet/effect/effect";
import { type Fiber, fork } from "@sekhmet/effect/fiber";
import {
	Cancelled,
	Failed,
	type FiberError,
	Panicked,
} from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import * as miniEnum from "@sekhmet/enum/core/mini";
import { Err, Ok, type Result } from "@sekhmet/enum/result";
import * as miniResult from "@sekhmet/enum/result/mini";
import { getStructParams } from "@sekhmet/primordials/struct";

/** The operator under test. */
function thenAlways<I, T, E>({
	work,
	last,
}: {
	work: Effect<I, T, E>;
	last: Effect<I, unknown, E>;
}): Effect<I, T, E> {
	return new Effect<I, T, E>((input, ctx) => {
		return Chained({
			firstStep: () => getStructParams(work)(input, ctx),
			nextStep: (result) => {
				return Chained({
					firstStep: () => getStructParams(last)(input, ctx),
					nextStep: (lastResult) => {
						return miniEnum.match(lastResult)({
							Ok: () => Ready(result),
							Err: (error) => Ready(miniResult.Err(error)),
						});
					},
				});
			},
		});
	});
}

/** The input every fiber here is given. */
const INPUT = "the input";

/** Forks `effect` with `stepBudget` steps a turn, and collects how it ends. */
function start<T, E>({
	effect,
	stepBudget,
}: {
	effect: Effect<string, T, E>;
	stepBudget: number;
}): { fiber: Fiber<string, T, E>; results: Result<T, FiberError<E>>[] } {
	const runtime = new Runtime({
		input: INPUT,
		config: {
			scheduler: new Scheduler({ schedule: sync() }),
			fiberConfig: { stepBudget },
		},
	});
	const results: Result<T, FiberError<E>>[] = [];
	const fiber = fork(runtime, effect);
	fiber.join((result) => results.push(result));
	return { fiber, results };
}

/** A last effect that logs the input it was given. */
function logInput(log: string[]): Effect<string, void, string> {
	return new Effect<string, void, string>((input) => {
		log.push(input);
		return Ready(Ok(undefined));
	});
}

interface Ending {
	readonly name: string;
	readonly work: Effect<string, number, string>;
	readonly result: Result<number, FiberError<string>>;
}

const bug = new Error("a bug");

const ENDINGS: readonly Ending[] = [
	{ name: "a success", work: Success(1), result: Ok(1) },
	{ name: "a failure", work: Failure("no"), result: Err(Failed("no")) },
	{
		name: "an exception",
		work: Success(1).map((): number => {
			throw bug;
		}),
		result: Err(Panicked(bug)),
	},
];

for (const stepBudget of [1, 1_024]) {
	for (const { name, work, result } of ENDINGS) {
		Deno.test(`last runs after ${name}, at ${stepBudget} steps a turn`, () => {
			// Given: work that ends that way
			const log: string[] = [];
			const effect = thenAlways({ work, last: logInput(log) });

			// When: a fiber runs it
			const { results } = start({ effect, stepBudget });

			// Then: it ended as the work did, and last ran once, with the input
			assertEquals(results, [result], "it should end as the work did");

			assertEquals(log, [INPUT], "last should run once, with the input");
		});
	}

	Deno.test(`a failing last wins, at ${stepBudget} steps a turn`, () => {
		// Given: work that succeeds, and a last effect that fails
		const effect = thenAlways({ work: Success(1), last: Failure("full") });

		// When: a fiber runs it
		const { results } = start({ effect, stepBudget });

		// Then: the failure wins
		assertEquals(results, [Err(Failed("full"))], "last's failure should win");
	});

	Deno.test(`a cancel skips last, at ${stepBudget} steps a turn`, () => {
		// Given: a fiber that waits on its work
		const log: string[] = [];
		const work = new Effect<string, number, string>(() => Async(() => {}));
		const effect = thenAlways({ work, last: logInput(log) });
		const { fiber, results } = start({ effect, stepBudget });

		// When: it is cancelled
		fiber.cancel();

		// Then: last never ran
		assertEquals(
			results,
			[Err(Cancelled<never>())],
			"the fiber should be cancelled",
		);

		assertEquals(log, [], "last should not run");
	});
}
```

`last` logs the input it was given, so an operator that passes on the wrong one
fails here, as does one that runs `last` twice.

If your operator may be nested deeply, run it nested 100,000 times too. A stack
overflow ends the fiber `Panicked` with a `RangeError`.

## When a test hangs

Give the test a `timeout`, in milliseconds, and it fails instead of hanging. It
stops a loop that never yields, too:

```ts ignore
Deno.test({
	name: "the import ends",
	timeout: 1_000,
	fn: async () => {
		// …
	},
});
```

Then ask the fiber what it is doing:

```ts
import { assert } from "@std/assert";
import { Async } from "@sekhmet/effect/continuation";
import { Effect, Success } from "@sekhmet/effect/effect";
import { type Fiber, fork } from "@sekhmet/effect/fiber";
import { FiberState } from "@sekhmet/effect/fiber-state";
import { Runtime } from "@sekhmet/effect/runtime";
import { type ScheduleFn, Scheduler, sync } from "@sekhmet/effect/scheduler";
import { getStructParams } from "@sekhmet/primordials/struct";

/** What `fiber` is doing now: it holds a mini state, seen here as a main one. */
function stateOf<I, T, E>(fiber: Fiber<I, T, E>): FiberState<I, T, E> {
	return FiberState.fromMini(getStructParams(fiber).fiberState);
}

/** A runtime whose scheduler runs its turns with `schedule`. */
function runtimeOn(schedule: ScheduleFn): Runtime<void> {
	return new Runtime<void>({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule }) },
	});
}

Deno.test("a fiber that hangs says why", () => {
	// Given: an effect that waits for ever, and one whose turn never comes
	const waiting = new Effect<void, number, never>(() => Async(() => {}));
	const noTurns: ScheduleFn = () => {};

	// When: each is forked
	const suspended = fork(runtimeOn(sync()), waiting);
	const queued = fork(runtimeOn(noTurns), Success(1));

	// Then: the first waits on its Async, and the second to start
	assert(stateOf(suspended).isSuspended(), "it should wait on its Async");

	assert(stateOf(queued).isQueued(), "it should wait for its first turn");
});
```

| What you see                            | Why                                  | What to do                                                            |
| --------------------------------------- | ------------------------------------ | --------------------------------------------------------------------- |
| `Queued`                                | no turn has run                      | crank a turn, or let the schedule's microtask or timer run            |
| `Suspended`                             | its `Async` hasn't called `resolve`  | tick the clock, answer the call, or find the path that never resolves |
| `Promise resolution is still pending …` | you awaited a fiber nothing can end  | the same; a check of `results` says which assertion failed            |
| `fork` never returns                    | a loop that never waits, on `sync()` | set a `timeout`, or [crank it](#crank-a-fiber-by-hand) with a bound   |
| `fork` returns, and no timer fires      | the same loop, on `microtask()`      | the same                                                              |
| it ends, after the real time            | no `FakeTime` when the timer started | [create it before the fork](#timers)                                  |

A test that hangs while it awaits under `FakeTime` never gives the real clock
back, so a later `new FakeTime()` in the same file fails with `Cannot construct
FakeTime: time is already faked`. Look at the first failure in the file.

[Choose a continuation](./continuations.md) explains what makes a fiber wait, and
the [recipes](./recipes.md) have effects to try these tests on. When a test fails
and you don't see why, look up what you see in
[common mistakes](./common-mistakes.md).
