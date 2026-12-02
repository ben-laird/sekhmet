---
kind: how-to
---

# Common mistakes

Find what you see, then what went wrong and how to fix it. Each example runs the
mistake and the fix together, so you can paste one and change it. Where the cause
is a **known bug** in this package, the entry says so and links the issue: it
isn't your mistake.

## Find your symptom

| What you see                                                   | Go to                                                                                                                       |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Every run gives the same answer                                | [The work ran once, when I built it](#the-work-ran-once-when-i-built-it)                                                    |
| A value is an `Effect` or a `Promise`                          | [The value is an effect or a promise](#the-value-is-an-effect-or-a-promise)                                                 |
| The result isn't there after `fork`                            | [Nothing has happened when fork returns](#nothing-has-happened-when-fork-returns)                                           |
| The effect ran before `fork` returned                          | [It runs before fork returns](#it-runs-before-fork-returns)                                                                 |
| A fiber never completes                                        | [One path never resolves](#the-fiber-waits-for-ever), [a callback threw](#an-uncaught-error-and-a-fiber-that-waits)         |
| `fork` never returns, or timers never fire                     | [The program hangs at full CPU](#the-program-hangs-at-full-cpu)                                                             |
| `scheduler.run` throws                                         | [A raw task throws out of the scheduler](#a-raw-task-throws-out-of-the-scheduler)                                           |
| A bug disappears without a trace                               | [Nobody hears of a panic](#nobody-hears-of-a-panic) (bug)                                                                   |
| A `try` catches nothing                                        | [A try around fork catches nothing](#a-try-around-fork-catches-nothing)                                                     |
| A fiber ends `Panicked` with `Panic (NotAContinuation)`        | [A step returns no continuation](#a-step-returns-no-continuation)                                                           |
| `orElse` doesn't run                                           | [orElse skips a throw](#orelse-skips-a-throw)                                                                               |
| `orElse` hides a bug or a cancel                               | [orElse swallows a panic](#orelse-swallows-a-panic)                                                                         |
| An `Async` ends with a result you didn't expect                | [The wrong result wins](#the-wrong-result-wins)                                                                             |
| `join` throws, or its throw is only logged                     | [A throw in a join callback](#a-throw-in-a-join-callback) (bug)                                                             |
| A test passes whatever its `join` callback asserts             | [Asserting inside join](./testing.md#the-mistake-asserting-inside-join)                                                     |
| A file, lock or connection stays open                          | [The cleanup does not run](#the-cleanup-does-not-run)                                                                       |
| `cancel` has no effect                                         | [The cancel arrives too late](#the-cancel-arrives-too-late)                                                                 |
| Work goes on after a cancel                                    | [The work goes on after a cancel](#the-work-goes-on-after-a-cancel)                                                         |
| A cancelled `zip` leaves its sides running                     | [A cancelled zip leaves a side running](#a-cancelled-zip-leaves-a-side-running) (bug)                                       |
| Cancelling logs `Maximum call stack size exceeded`             | [Cancelling many zips overflows the stack](#cancelling-many-zips-overflows-the-stack) (bug)                                 |
| A joiner can't tell why a fiber was cancelled                  | [Cancelled gives no reason](#cancelled-gives-no-reason) (missing feature)                                                   |
| Timers and I/O are late, or the page freezes                   | [Timers never get a turn](#timers-never-get-a-turn), [each turn is too long](#the-page-freezes-on-macrotask)                |
| A short fiber waits for a long one                             | [One fiber holds up the others](#one-fiber-holds-up-the-others)                                                             |
| `a fiber's stepBudget must be a positive integer`              | [A step budget of 0 panics](#a-step-budget-of-0-panics)                                                                     |
| A loop is slow                                                 | [A loop takes seconds](#a-loop-takes-seconds)                                                                               |
| `Type 'Config' is not assignable to type 'void'`               | [A step cannot read its input](#a-step-cannot-read-its-input) (bug, with `joinEffect`)                                      |
| Two errors, or two values, don't fit together                  | [Two errors do not unify](#two-errors-do-not-unify)                                                                         |
| The error is `unknown`                                         | [The error type is unknown](#the-error-type-is-unknown)                                                                     |
| `'Promise<void>' is not assignable to type 'Cancellation'`     | [An async function is a type error](#an-async-function-is-a-type-error)                                                     |
| `Property 'cancel' does not exist`, or two equal values aren't | [A method is missing](#a-method-is-missing)                                                                                 |
| `FiberError` isn't assignable to `FiberError`                  | [A method is missing](#a-method-is-missing)                                                                                 |
| `FiberError` isn't assignable to `EffectError`                 | [The wrong Failed](#the-wrong-failed)                                                                                       |
| A state you saved has changed                                  | [A state you saved changes](#a-state-you-saved-changes)                                                                     |
| `RangeError` before anything runs                              | [Building the effect overflows the stack](#building-the-effect-overflows-the-stack)                                         |
| A fiber ends `Panicked(RangeError)`                            | [A function calls itself directly](./continuations.md#recursion)                                                            |
| Memory grows                                                   | [In a loop](#memory-grows-with-each-round-of-a-loop), or [on a long-lived fiber](#memory-grows-on-a-long-lived-fiber) (bug) |

## It runs too early, or not at all

### The work ran once, when I built it

You see: one request however many times you fork, or a request with no fork.

What went wrong: you handed the effect a promise that had already started. The
same happens with `Success(work())`, which calls `work` when you
[build](./continuations.md#the-mistake-working-while-you-build).

Fix: hand it a function, and call that inside the effect.

```ts
import { assertEquals } from "@std/assert";
import { Async, Ready } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { Failed } from "@sekhmet/effect/effect-error";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import * as miniResult from "@sekhmet/enum/result/mini";

let requests = 0;
function request(): Promise<string> {
	requests++;
	return Promise.resolve("body");
}

function fromPromise<T>(start: () => Promise<T>): Effect<unknown, T, unknown> {
	return new Effect<unknown, T, unknown>(() => {
		return Async((resolve) => {
			start().then(
				(value) => resolve(Ready(miniResult.Ok(value))),
				(reason: unknown) => {
					resolve(Ready(miniResult.Err(Failed(reason))));
				},
			);
		});
	});
}

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});

// The mistake: the request starts here, with no fork
const started = request();
const tooEarly = fromPromise(() => started);
fork(runtime, tooEarly);
fork(runtime, tooEarly);

assertEquals(requests, 1, "both forks should share the request made earlier");

// The fix
requests = 0;
const eachRun = fromPromise(request);

assertEquals(requests, 0, "building the effect should make no request");

fork(runtime, eachRun);
fork(runtime, eachRun);

assertEquals(requests, 2, "each fork should make its own request");
```

### The value is an effect or a promise

You see: a step that never ran, and a result that holds an `Effect` or a
`Promise`.

What went wrong: `map` changes the value and runs nothing. If the callback
returns an effect, that effect _is_ the value. An `async` callback makes the value
a promise, and nobody hears if it rejects.

Fix: `andThen` runs the effect you return. Turn a promise into an effect first,
with [`fromPromise`](./recipes.md#wrap-a-promise).

```ts
import { assert, assertEquals } from "@std/assert";
import { Ready } from "@sekhmet/effect/continuation";
import { Effect, Success } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import * as miniResult from "@sekhmet/enum/result/mini";

const saved: number[] = [];
function save(n: number): Effect<unknown, string, never> {
	return new Effect<unknown, string, never>(() => {
		saved.push(n);
		return Ready(miniResult.Ok("saved"));
	});
}

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});

const values: unknown[] = [];
fork(runtime, Success(1).map(save)).join((result) => {
	values.push(result.unwrap());
});
fork(
	runtime,
	Success(2).map(async (n) => n),
).join((result) => {
	values.push(result.unwrap());
});

assert(values[0] instanceof Effect, "map should leave the effect unrun");
assert(values[1] instanceof Promise, "map should not wait for the promise");
assertEquals(saved, [], "nothing should have been saved");

// The fix
fork(runtime, Success(1).andThen(save)).join((result) => {
	values.push(result.unwrap());
});

assertEquals(values[2], "saved", "andThen should run the effect");
assertEquals(saved, [1], "andThen should have saved the value");
```

### Nothing has happened when fork returns

You see: the result is empty right after `fork`, or a child hasn't started right
after `ctx.fork`, even on `sync()`.

What went wrong: `fork` queues the effect. `sync()` runs the queue at once, but
only if it isn't running it already, so a fork from inside an effect waits its
turn. The other schedules always come back first.

Fix: read the result in `join`, or continue with `joinEffect`.

```ts
import { assertEquals } from "@std/assert";
import { Ready } from "@sekhmet/effect/continuation";
import { Effect, Success } from "@sekhmet/effect/effect";
import { Fiber, fork } from "@sekhmet/effect/fiber";
import type { FiberError } from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Ok } from "@sekhmet/enum/result";
import * as miniResult from "@sekhmet/enum/result/mini";
import { getStructParams } from "@sekhmet/primordials/struct";

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});

// The mistake: expecting the child to have run
const tooSoon = new Effect<void, number[], never>((_input, ctx) => {
	const values: number[] = [];
	ctx.fork(
		Success(1).inspect((n) => {
			values.push(n);
		}),
		undefined,
	);
	return Ready(miniResult.Ok([...values]));
});

// The fix
const waited = new Effect<void, number[], FiberError<never>>((input, ctx) => {
	const child = Fiber.fromMini(ctx.fork(Success(1), undefined));
	const values = child.joinEffect().map((n) => [n]);
	return getStructParams(values)(input, ctx);
});

const results: unknown[] = [];
fork(runtime, tooSoon).join((result) => results.push(result));
fork(runtime, waited).join((result) => results.push(result));

assertEquals(
	results,
	[Ok([]), Ok([1])],
	"only the effect that waits should see its child's value",
);
```

### It runs before fork returns

You see: the effect has started, or finished, before the line after `fork` runs.

What went wrong: the schedule runs a turn whose `reason` is `"Started"` at once.
`sync()` does, and so does a schedule of your own that calls `runStep` for it.
The other built-in schedules always return from `fork` first.

Fix: use one of them, or set up what the effect needs before you fork it.

```ts
import { assertEquals } from "@std/assert";
import { Ready } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import {
	Scheduler,
	type ScheduleFn,
	sync,
	throttled,
} from "@sekhmet/effect/scheduler";
import * as miniResult from "@sekhmet/enum/result/mini";

async function ranBeforeForkReturned(schedule: ScheduleFn): Promise<boolean[]> {
	const runtime = new Runtime<void>({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule }) },
	});
	const seen: boolean[] = [];
	for (let i = 0; i < 4; i++) {
		let ran = false;
		const effect = new Effect<void, void, never>(() => {
			ran = true;
			return Ready(miniResult.Ok(undefined));
		});
		const fiber = fork(runtime, effect);
		seen.push(ran);
		await new Promise<void>((resolve) => fiber.join(() => resolve()));
	}
	return seen;
}

assertEquals(
	await ranBeforeForkReturned(sync()),
	[true, true, true, true],
	"sync should run each effect before its fork returns",
);

assertEquals(
	await ranBeforeForkReturned(throttled({ turnsPerTick: 4 })),
	[false, false, false, false],
	"throttled should always return from fork first",
);
```

## It hangs

### The fiber waits for ever

You see: no result, no error, and an idle process.

What went wrong: an `Async` has a path that never calls `resolve`. Often it is the
error path.

Fix: call `resolve` on every path. If the work may never call back, resolve from
a timer too, and stop the timer and the work in the cleanup. In a test,
[ask the fiber what it is doing](./testing.md#when-a-test-hangs).

```ts
import { assertEquals } from "@std/assert";
import { Async, Ready } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { Failed } from "@sekhmet/effect/effect-error";
import { fork } from "@sekhmet/effect/fiber";
import * as fiberError from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Err } from "@sekhmet/enum/result";
import * as miniResult from "@sekhmet/enum/result/mini";

/** A callback API whose file is missing. */
function readFile(
	callback: (end: { error: string } | { text: string }) => void,
): void {
	callback({ error: "not found" });
}

const readWrong = new Effect<void, string, string>(() => {
	return Async((resolve) => {
		readFile((end) => {
			if ("text" in end) resolve(Ready(miniResult.Ok(end.text)));
		});
	});
});

const read = new Effect<void, string, string>(() => {
	return Async((resolve) => {
		readFile((end) => {
			if ("text" in end) {
				resolve(Ready(miniResult.Ok(end.text)));
			} else {
				resolve(Ready(miniResult.Err(Failed(end.error))));
			}
		});
	});
});

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});

const results: unknown[] = [];
fork(runtime, readWrong).join((result) => results.push(result));

assertEquals(results, [], "the fiber should still be waiting");

fork(runtime, read).join((result) => results.push(result));

assertEquals(
	results,
	[Err(fiberError.Failed("not found"))],
	"the fiber should fail with the callback's error",
);
```

### An uncaught error, and a fiber that waits

You see: an uncaught error from a timer or an event, and a fiber that never
completes.

What went wrong: the callback threw before it called `resolve`. It runs later,
outside the fiber, so the fiber can't catch it.

Fix: resolve with a `Deferred`, and do the work that can throw in there. The fiber
runs that, and catches what it throws.

```ts
import { assertEquals, assertThrows } from "@std/assert";
import { Async, Deferred, Ready } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Panicked } from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Err } from "@sekhmet/enum/result";
import * as miniResult from "@sekhmet/enum/result/mini";

const boom = new Error("boom");
function work(): number {
	throw boom;
}

const timers: (() => void)[] = []; // stands for setTimeout

const throwsOutside = new Effect<void, number, never>(() => {
	return Async((resolve) => {
		timers.push(() => resolve(Ready(miniResult.Ok(work()))));
	});
});

const throwsInside = new Effect<void, number, never>(() => {
	return Async((resolve) => {
		timers.push(() => {
			resolve(Deferred(() => Ready(miniResult.Ok(work()))));
		});
	});
});

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});

const results: unknown[] = [];
fork(runtime, throwsOutside).join((result) => results.push(result));

assertThrows(
	() => timers[0]?.(),
	Error,
	"boom",
	"the timer itself should throw",
);
assertEquals(results, [], "the fiber should still be waiting");

fork(runtime, throwsInside).join((result) => results.push(result));
timers[1]?.();

assertEquals(
	results,
	[Err(Panicked(boom))],
	"the fiber should catch the throw and panic",
);
```

### The program hangs at full CPU

You see: `fork` never returns, or timers and I/O never happen.

What went wrong: a loop of `Deferred` or `Chained` steps waits for something that
can only happen between steps, such as a timer. A step budget lets other _fibers_
in. It lets the event loop in only if the schedule does, and `sync()` and
`microtask()` don't.

Run on its own on `sync()`, this never ended: killed after 5 seconds, it had
printed only `forking`. On `microtask()` it also printed `forked`, and then hung:

```ts ignore
let ready = false;
setTimeout(() => {
	ready = true;
}, 10);

function poll(): EffectOutput<string, never> {
	if (ready) return Ready(miniResult.Ok("ready"));
	return Deferred(poll);
}

console.log("forking");
fork(runtime, new Effect<void, string, never>(poll));
console.log("forked");
```

Fix: don't poll. Wait with an `Async`, which takes no steps while it waits:

```ts
import { assertEquals } from "@std/assert";
import { Async, Ready } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import type { FiberError } from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Ok, type Result } from "@sekhmet/enum/result";
import * as miniResult from "@sekhmet/enum/result/mini";

const waitUntilReady = new Effect<void, string, never>(() => {
	return Async((resolve) => {
		const timer = setTimeout(() => {
			resolve(Ready(miniResult.Ok("ready")));
		}, 10);

		return () => clearTimeout(timer);
	});
});

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});

const result = await new Promise<Result<string, FiberError<never>>>(
	(resolve) => {
		fork(runtime, waitUntilReady).join(resolve);
	},
);

assertEquals(
	result,
	Ok("ready"),
	"the timer should fire while the fiber waits",
);
```

### A raw task throws out of the scheduler

You see: `scheduler.run` throws, or the event loop gets an uncaught error.

What went wrong: a raw task you gave `scheduler.run` threw. The other tasks and
fibers still run, then the throw leaves the scheduler: out of `run` on `sync()`,
and into the event loop on a schedule that yields. It leaves once the turns that
ran without a yield are over, unchanged if it is the only one; several leave
together as one `AggregateError`. Fibers catch what their effects throw.

Fix: fork an effect instead of running a raw task.

```ts
import { assert, assertEquals, assertThrows } from "@std/assert";
import { Effect, Success } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Panicked } from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Err, Ok } from "@sekhmet/enum/result";

const boom = new Error("boom");
function task(): never {
	throw boom;
}

const scheduler = new Scheduler({ schedule: sync() });
assertThrows(
	() => scheduler.run(task),
	Error,
	"boom",
	"the task's throw should leave the scheduler",
);

assert(scheduler.state.isIdle(), "the scheduler should go on");

// The fix: an effect
const results: unknown[] = [];
const runtime = new Runtime<void>({ input: undefined, config: { scheduler } });
const asEffect = new Effect<void, never, never>(task);
for (const effect of [asEffect, Success(1)]) {
	fork(runtime, effect).join((result) => results.push(result));
}

assertEquals(
	results,
	[Err(Panicked(boom)), Ok(1)],
	"the next fiber should run after one that panicked",
);
```

## The error is lost, or wrong

### Nobody hears of a panic

**Known bug:** [#212](https://github.com/ben-laird/sekhmet/issues/212).

You see: nothing. An effect threw, and there is no error and no log.

What went wrong: the throw ended the fiber `Panicked`, and the only way to hear of
that is to `join` the fiber. No panic hook is called. A throw in a
cleanup, or in a `join` callback that the fiber calls, is only logged with
`console.error`.

Until it is fixed: join every fiber you fork, and report a `Panicked` yourself.

```ts
import { assertEquals } from "@std/assert";
import { type Effect, Success } from "@sekhmet/effect/effect";
import { type Fiber, fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import * as miniEnum from "@sekhmet/enum/core/mini";

const boom = new Error("boom");
function throws(): never {
	throw boom;
}

const reported: unknown[] = [];
function forkReporting<I, T, E>({
	runtime,
	effect,
}: {
	runtime: Runtime<I>;
	effect: Effect<I, T, E>;
}): Fiber<I, T, E> {
	const fiber = fork(runtime, effect);
	fiber.join((result) => {
		miniEnum.match(result)({
			Ok: () => {},
			Err: (error) => {
				miniEnum.match(error)({
					Failed: () => {},
					Cancelled: () => {},
					Panicked: (exception) => reported.push(exception),
				});
			},
		});
	});
	return fiber;
}

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});

fork(runtime, Success(1).map(throws));

assertEquals(reported, [], "a fiber nobody joined should panic in silence");

forkReporting({ runtime, effect: Success(1).map(throws) });

assertEquals(reported, [boom], "a joined fiber's panic should be reported");
```

### A try around fork catches nothing

You see: a `catch` around `fork` that never runs, even on `sync()`.

What went wrong: the fiber catches everything its effect throws, and completes
`Panicked`. A `try` _inside_ an effect has the same trouble with a later step: see
[`Deferred`](./continuations.md#the-mistake-expecting-to-be-there-when-it-runs)
and
[running the inner effect yourself](./continuations.md#the-mistake-running-the-inner-effect-yourself).

Fix: read the result.

```ts
import { assertEquals } from "@std/assert";
import { Success } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import * as miniEnum from "@sekhmet/enum/core/mini";

function throws(): never {
	throw new Error("boom");
}

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});

const heard: string[] = [];
try {
	fork(runtime, Success(1).map(throws));
} catch {
	heard.push("catch");
}

assertEquals(heard, [], "fork should not throw");

fork(runtime, Success(1).map(throws)).join((result) => {
	miniEnum.match(result)({
		Ok: () => {},
		Err: (error) => {
			miniEnum.match(error)({
				Failed: () => {},
				Cancelled: () => {},
				Panicked: (exception) => heard.push(String(exception)),
			});
		},
	});
});

assertEquals(heard, ["Error: boom"], "join should hear of the throw");
```

### A step returns no continuation

You see: a fiber ends `Panicked`, with `Panic (NotAContinuation)` and a message
such as `an effect step must return a continuation, got a Promise; an async
function can't be a step: use Async`.

What went wrong: an effect's function, a `Deferred` step, or an `Async`'s
`resolve` handed the fiber something other than a continuation. The likeliest is
an `async` function, which returns a `Promise`; others are `undefined` from a
missing `return`, or a `Result` not wrapped in `Ready`. Types rule them out, so
they come from JavaScript, an `any`, or a type assertion. The fiber ends
`Panicked`; the scheduler and the other fibers go on.

Fix: return a continuation from every step. To wait for a promise, use
[`Async`](./continuations.md); for a value, `Ready(Ok(value))`.

```ts
import { assert, assertEquals } from "@std/assert";
import { Async, Ready } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Ok } from "@sekhmet/enum/result";
import * as miniResult from "@sekhmet/enum/result/mini";
import { Panic } from "@sekhmet/panic";

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});

// @ts-expect-error: an async function returns a Promise, not a continuation
const promised = new Effect<void, number, never>(async () => {
	return Ready(miniResult.Ok(await Promise.resolve(1)));
});
const payloads: unknown[] = [];
fork(runtime, promised).join((result) => {
	payloads.push(result.unwrapErr().unwrapPanicked());
});
const [payload] = payloads;

assert(
	payload instanceof Panic && payload.name === "Panic (NotAContinuation)",
	"the fiber should end Panicked",
);

// The fix: wait for the promise with Async
const work = Promise.resolve(1);
const waited = new Effect<void, number, never>(() => {
	return Async((resolve) => {
		work.then((value) => resolve(Ready(miniResult.Ok(value))));
	});
});
const results: unknown[] = [];
fork(runtime, waited).join((result) => results.push(result));
await work; // after the fiber's own callback on it

assertEquals(results, [Ok(1)], "the fiber should succeed");
```

### orElse skips a throw

You see: a fiber that ends `Panicked`, past an `orElse` meant to recover it.

What went wrong: a throw is a bug, so no error handler sees it: not `orElse`,
`or`, `mapError`, `mapOr`, `mapOrElse` or `inspectError`. The types don't show it
either: `map(JSON.parse)` still has the error `never`.

Fix: if you expect the failure, catch it where it is thrown, and return a
`Failure`. If you don't, fix the bug, or fall back at the edge with
[`recoverThrow`](./continuations.md#chained-you-must-see-a-result-first).

```ts
import { assertEquals } from "@std/assert";
import { type Effect, Failure, Success } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";

const text: Effect<unknown, string, string> = Success("{ not json");

const throwing = text
	.map((json): unknown => JSON.parse(json))
	.orElse(() => Success("default"));
// {}

function parse(json: string): Effect<unknown, unknown, string> {
	let value: unknown;
	try {
		value = JSON.parse(json);
	} catch {
		return Failure("bad json");
	}
	return Success(value);
}
const failing = text.andThen(parse).orElse(() => Success("default"));

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});

const oks: boolean[] = [];
for (const effect of [throwing, failing]) {
	fork(runtime, effect).join((result) => oks.push(result.isOk()));
}

assertEquals(oks, [false, true], "only the typed failure should be recovered");
```

### orElse swallows a panic

You see: an `orElse` after `joinEffect` that treats a bug, or a cancel, as an
ordinary failure.

What went wrong: `joinEffect` fails with the fiber's whole `FiberError`, as a
typed failure. So `Panicked` and `Cancelled` reach `orElse` too.

Fix: match the error. Recover from `Failed`, and throw the rest again.

```ts
import { assertEquals } from "@std/assert";
import { type Effect, Success } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Panicked } from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import * as miniEnum from "@sekhmet/enum/core/mini";
import { Err, Ok } from "@sekhmet/enum/result";

const boom = new Error("a bug");
function throws(): number {
	throw boom;
}

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});
const buggy = fork(runtime, Success(1).map(throws));

const swallowed = buggy.joinEffect().orElse(() => Success(0));
const passedOn = buggy
	.joinEffect()
	.orElse((error): Effect<unknown, number, never> => {
		return miniEnum.match(error)({
			Failed: () => Success(0),
			Cancelled: () => {
				throw new Error("the fiber was cancelled");
			},
			Panicked: (exception) => {
				throw exception;
			},
		});
	});
// {}

const results: unknown[] = [];
for (const effect of [swallowed, passedOn]) {
	fork(runtime, effect).join((result) => results.push(result));
}

assertEquals(
	results,
	[Ok(0), Err(Panicked(boom))],
	"only the handler that matches should let the bug through",
);
```

### The wrong result wins

You see: an `Async` that ends with an earlier result than you meant, or
`Panicked` when it had succeeded.

What went wrong: one of two things.

- It called `resolve` twice. The first call counts, and the rest are ignored
  without a word. A missing `return` is the usual cause.
- Its function threw after it called `resolve`. The throw wins, and the result is
  lost.

Fix: `return` after you resolve, and make `resolve` the last thing you do.

```ts
import { assertEquals } from "@std/assert";
import { Async, Ready } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { Failed } from "@sekhmet/effect/effect-error";
import { fork } from "@sekhmet/effect/fiber";
import * as fiberError from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Err, Ok } from "@sekhmet/enum/result";
import * as miniResult from "@sekhmet/enum/result/mini";

const cache = new Map<string, string>();
const boom = new Error("boom");
function log(): void {
	throw boom;
}

const twice = new Effect<void, string, string>(() => {
	return Async((resolve) => {
		const found = cache.get("key");
		if (found === undefined) {
			resolve(Ready(miniResult.Err(Failed("not cached"))));
		}
		resolve(Ready(miniResult.Ok(found ?? "default")));
	});
});

const thenThrows = new Effect<void, string, string>(() => {
	return Async((resolve) => {
		resolve(Ready(miniResult.Ok("value")));
		log();
	});
});

const once = new Effect<void, string, string>(() => {
	return Async((resolve) => {
		const found = cache.get("key");
		if (found === undefined) {
			resolve(Ready(miniResult.Ok("default")));
			return;
		}
		resolve(Ready(miniResult.Ok(found)));
	});
});

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});

const results: unknown[] = [];
for (const effect of [twice, thenThrows, once]) {
	fork(runtime, effect).join((result) => results.push(result));
}

assertEquals(
	results,
	[
		Err(fiberError.Failed("not cached")),
		Err(fiberError.Panicked(boom)),
		Ok("default"),
	],
	"the first resolve should win, unless the function then throws",
);
```

The other order is safe: if the function throws before it resolves, the fiber
panics at once, and a later `resolve` is ignored.

### A throw in a join callback

**Known bugs:** [#257](https://github.com/ben-laird/sekhmet/issues/257): what
happens to the throw depends on whether the fiber is complete. And
[#212](https://github.com/ben-laird/sekhmet/issues/212): one that is only logged
should be [reported once](#nobody-hears-of-a-panic), through the runtime's panic
boundary.

You see: a throw in a `join` callback that is sometimes thrown out of `join`, and
sometimes only logged as `Fiber finalizer threw:`.

What went wrong: on a fiber that is already complete, `join` calls you back at
once, and your throw goes to whoever called `join`. On one that isn't, the fiber
calls you later, logs the throw, and goes on to the next callback. On `sync()` it
is often the first.

Until it is fixed: don't throw there. Put what can throw in the effect, with `map` or `andThen`.

```ts
import { assertEquals, assertThrows } from "@std/assert";
import { Async, Ready } from "@sekhmet/effect/continuation";
import { Effect, Success } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Panicked } from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Err } from "@sekhmet/enum/result";
import * as miniResult from "@sekhmet/enum/result/mini";

const boom = new Error("boom");
function throws(): never {
	throw boom;
}

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});

const complete = fork(runtime, Success(1));
assertThrows(
	() => complete.join(throws),
	Error,
	"boom",
	"joining a complete fiber should throw what the callback throws",
);

// The same callback on a fiber that isn't complete
const callbacks: (() => void)[] = [];
const waiting = new Effect<void, number, never>(() => {
	return Async((resolve) => {
		callbacks.push(() => resolve(Ready(miniResult.Ok(1))));
	});
});
const logged: unknown[] = [];
const consoleError = console.error;
console.error = (message: unknown) => logged.push(message);
fork(runtime, waiting).join(throws);
callbacks[0]?.();
console.error = consoleError;

assertEquals(
	logged,
	["Fiber finalizer threw:"],
	"a pending fiber should log what the callback throws",
);

// The fix
const results: unknown[] = [];
fork(runtime, Success(1).map(throws)).join((result) => results.push(result));

assertEquals(
	results,
	[Err(Panicked(boom))],
	"a throw in the effect should be in its result",
);
```

## Cancelling and cleaning up

### The cleanup does not run

You see: a file, lock or listener that stays open, or a cleanup that never logs.

What went wrong: a cleanup isn't a `finally`. It runs in one case: the fiber is
cancelled while it waits on that `Async`. It doesn't run when the work succeeds,
fails or throws. And a step after the work, such as a `nextStep` that closes the
file, doesn't run on a cancel.

Fix: close in both places: in the callback, before you resolve, and in the
cleanup. [Cancellation and cleanup](./continuations.md#cancellation-and-cleanup)
says more.

```ts
import { assertEquals } from "@std/assert";
import { Async, Ready } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import * as miniResult from "@sekhmet/enum/result/mini";

let open = 0;
const replies: (() => void)[] = []; // stands for the network

const leaky = new Effect<void, string, never>(() => {
	return Async((resolve) => {
		open++;
		replies.push(() => resolve(Ready(miniResult.Ok("reply"))));

		return () => {
			open--;
		};
	});
});

const closing = new Effect<void, string, never>(() => {
	return Async((resolve) => {
		open++;
		const close = () => {
			open--;
		};
		replies.push(() => {
			close();
			resolve(Ready(miniResult.Ok("reply")));
		});

		return close;
	});
});

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});

fork(runtime, leaky);
replies[0]?.();

assertEquals(open, 1, "the connection should be left open after a success");

open = 0;
fork(runtime, closing);
replies[1]?.();

assertEquals(open, 0, "the connection should be closed after a success");

fork(runtime, closing).cancel();

assertEquals(open, 0, "and after a cancel");
```

### The cancel arrives too late

You see: `cancel` from a timer or an event does nothing, and the fiber ends `Ok`.

What went wrong: the fiber completed first. A loop of steps on `sync()` finishes
before `fork` returns. On `microtask()` it finishes before any timer fires.

Fix: use a schedule that lets the event loop in, such as `macrotask()`. A cancel
takes effect between two steps, so it can't stop one long `map` callback: split
that into steps.

```ts
import { assertEquals } from "@std/assert";
import { Async, Deferred, Ready } from "@sekhmet/effect/continuation";
import { Effect, type EffectOutput } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Cancelled, type FiberError } from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import {
	macrotask,
	microtask,
	Scheduler,
	type ScheduleFn,
	sync,
} from "@sekhmet/effect/scheduler";
import { Err, Ok, type Result } from "@sekhmet/enum/result";
import * as miniResult from "@sekhmet/enum/result/mini";

function countDown(n: number): EffectOutput<string, never> {
	if (n === 0) return Ready(miniResult.Ok("finished"));
	return Deferred(() => countDown(n - 1));
}

async function cancelFromTimer(schedule: ScheduleFn): Promise<unknown> {
	const scheduler = new Scheduler({ schedule });
	const runtime = new Runtime<void>({
		input: undefined,
		config: { scheduler },
	});
	const work = new Effect<void, string, never>(() => countDown(100_000));
	const fiber = fork(runtime, work);
	const ended = new Promise<Result<string, FiberError<never>>>((resolve) => {
		fiber.join(resolve);
	});
	await new Promise<void>((resolve) => {
		setTimeout(() => {
			fiber.cancel();
			resolve();
		}, 0);
	});
	// A cancelled fiber may leave a turn queued: let it run, so no timer is left
	await new Promise<void>((resolve) => scheduler.run(resolve));
	return ended;
}

const finished = Ok("finished");
assertEquals(await cancelFromTimer(sync()), finished, "sync: too late");
assertEquals(
	await cancelFromTimer(microtask()),
	finished,
	"microtask: too late",
);

assertEquals(
	await cancelFromTimer(macrotask()),
	Err(Cancelled()),
	"macrotask: the timer should fire in time",
);
```

### The work goes on after a cancel

You see: you cancelled a fiber, and what it started still runs.

What went wrong: a cancel stops one fiber. It doesn't reach a child that the fiber
started with `ctx.fork`, nor a fiber it waits for with `joinEffect`, nor outside
work with [no cleanup](./continuations.md#the-mistake-no-cleanup).

Fix: if the work is the parent's own, fork it inside an `Async` and cancel it in
the cleanup. Leave a fiber that others share to whoever started it.

```ts
import { assertEquals } from "@std/assert";
import { Async, Ready } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { Failed } from "@sekhmet/effect/effect-error";
import { Fiber, fork } from "@sekhmet/effect/fiber";
import type { FiberError } from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import * as miniResult from "@sekhmet/enum/result/mini";
import { getStructParams } from "@sekhmet/primordials/struct";

let running = 0;
const work = new Effect<void, never, never>(() => {
	return Async(() => {
		running++;
		return () => {
			running--;
		};
	});
});

const leavesItsChild = new Effect<void, never, FiberError<never>>(
	(input, ctx) => {
		const child = Fiber.fromMini(ctx.fork(work, undefined));
		return getStructParams(child.joinEffect())(input, ctx);
	},
);

const ownsItsChild = new Effect<void, never, FiberError<never>>(
	(_input, ctx) => {
		return Async((resolve) => {
			const child = Fiber.fromMini(ctx.fork(work, undefined));
			child.join((result) => {
				resolve(Ready(miniResult.mapErr(result, (error) => Failed(error))));
			});

			return () => child.cancel();
		});
	},
);

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});

fork(runtime, leavesItsChild).cancel();

assertEquals(running, 1, "the child should outlive its parent and its waiter");

running = 0;
fork(runtime, ownsItsChild).cancel();

assertEquals(running, 0, "the child should end with its parent");
```

### A cancelled zip leaves a side running

**Known bug:** [#218](https://github.com/ben-laird/sekhmet/issues/218).

You see: now and then, a cancelled `zip` leaves both its sides running. A small
fiber `stepBudget` makes it more likely.

What went wrong: `zip` forks its sides in one step, and can be cancelled properly
only from the next. If the step budget runs out between the two, and the cancel
comes then, nothing cancels the sides.

Until it is fixed: a fiber `stepBudget` of `Infinity` closes the gap, since the
fiber then never stops between steps. The price is that
[one fiber can hold up the others](#one-fiber-holds-up-the-others).

```ts
import { assertEquals } from "@std/assert";
import { Async } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler } from "@sekhmet/effect/scheduler";

let running = 0;
const side = new Effect<void, never, never>(() => {
	return Async(() => {
		running++;
		return () => {
			running--;
		};
	});
});

/** Cancels a zip after so many turns, and says how many sides still run. */
function leftRunning({
	fiberBudget,
	turns,
}: {
	fiberBudget: number;
	turns: number;
}): number {
	running = 0;
	const queue: (() => void)[] = [];
	const scheduler = new Scheduler({
		schedule: (runStep) => void queue.push(runStep),
		stepBudget: 1,
	});
	const runtime = new Runtime<void>({
		input: undefined,
		config: { scheduler, fiberConfig: { stepBudget: fiberBudget } },
	});
	const fiber = fork(runtime, side.zip(side));
	for (let i = 0; i < turns; i++) queue.shift()?.();
	fiber.cancel();
	for (let turn = queue.shift(); turn; turn = queue.shift()) turn();
	return running;
}

const after = [0, 1, 2, 3, 4];
assertEquals(
	after.map((turns) => leftRunning({ fiberBudget: 2, turns })),
	[0, 2, 2, 2, 0],
	"a cancel in the gap should leave both sides running (the bug)",
);

assertEquals(
	after.map((turns) => leftRunning({ fiberBudget: Infinity, turns })),
	[0, 0, 0, 0, 0],
	"with no budget there should be no gap",
);
```

### Cancelling many zips overflows the stack

**Known bug:** [#248](https://github.com/ben-laird/sekhmet/issues/248).

You see: `Fiber cancellation cleanup threw: RangeError: Maximum call stack size
exceeded`, and fibers that still run.

What went wrong: cancelling a `zip` cancels its sides by calling into each, so a
`zip` in a `zip` in a `zip`, thousands deep, overflows the stack. Folding a list
with `zip` builds one:

```ts ignore
let all: Effect<void, unknown, never> = side;
for (let i = 0; i < 4000; i++) {
	all = all.zip(side);
}
fork(runtime, all).cancel();
// On Deno, in eight runs: 4001 sides started, 2321 to 3597 were cleaned up, and a
// RangeError was logged. At 2000 all were cleaned up. The numbers depend on the
// engine and its stack, and differ from run to run.
```

Until it is fixed: zip in pairs, so that the depth is the logarithm of the count.

```ts
import { assertEquals } from "@std/assert";
import { Async } from "@sekhmet/effect/continuation";
import { Effect, Success } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";

function zipAll<I, T, E>(
	effects: readonly Effect<I, T, E>[],
): Effect<I, readonly T[], E> {
	const [first] = effects;
	if (first === undefined) return Success<readonly T[], E>([]);
	if (effects.length === 1) return first.map((value) => [value]);

	const middle = Math.floor(effects.length / 2);
	const left = zipAll(effects.slice(0, middle));
	const right = zipAll(effects.slice(middle));
	return left.zip(right).map(([a, b]) => [...a, ...b]);
}

let running = 0;
const side = new Effect<void, never, never>(() => {
	return Async(() => {
		running++;
		return () => {
			running--;
		};
	});
});

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});
const fiber = fork(runtime, zipAll(Array.from({ length: 4001 }, () => side)));

assertEquals(running, 4001, "every side should start");

fiber.cancel();

assertEquals(running, 0, "every side should be cleaned up");
```

### Cancelled gives no reason

**Not supported yet:** [#213](https://github.com/ben-laird/sekhmet/issues/213).

You see: joiners get `Cancelled()`, and can't tell a timeout from a shutdown.

What went wrong: `cancel` takes no reason, so there is none to read.

Until it does: keep the reason yourself, and set it before you cancel, since
joiners run during `cancel`.

```ts
import { assertEquals } from "@std/assert";
import { Async } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import * as miniEnum from "@sekhmet/enum/core/mini";

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});
const waiting = new Effect<void, never, never>(() => Async(() => {}));
const fiber = fork(runtime, waiting);

let reason: "timeout" | "shutdown" | undefined;
const endings: string[] = [];
fiber.join((result) => {
	miniEnum.match(result)({
		Ok: () => {},
		Err: (error) => {
			miniEnum.match(error)({
				Failed: () => {},
				Cancelled: () => endings.push(`cancelled: ${reason}`),
				Panicked: () => {},
			});
		},
	});
});

reason = "shutdown";
fiber.cancel();

assertEquals(
	endings,
	["cancelled: shutdown"],
	"the joiner should read the reason set before the cancel",
);
```

## Schedulers and budgets

### Timers never get a turn

You see: timers, I/O or rendering wait until all the fibers are done.

What went wrong: the schedule stays in microtasks, which run before any timer.
`microtask()` always does. `adaptive()` does while its queue is deep (16 tasks by
default), and `batched()` after a full turn (64 tasks by default). So the two that
yield in a small test, or for a fiber that awaits in a loop, stop yielding under
load.

Fix: use `macrotask()` or `throttled()` when the event loop must get its turn, or
raise `busyThreshold` or `fullTurnThreshold` beyond your load.

```ts
import { assertEquals } from "@std/assert";
import { Async, Deferred, Ready } from "@sekhmet/effect/continuation";
import { Effect, type EffectOutput } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import {
	adaptive,
	batched,
	macrotask,
	microtask,
	Scheduler,
	type ScheduleFn,
} from "@sekhmet/effect/scheduler";
import * as miniResult from "@sekhmet/enum/result/mini";

/** Whether a timer set at the start fires before the last fiber ends. */
async function timerFires({
	schedule,
	fibers,
}: {
	schedule: ScheduleFn;
	fibers: number;
}): Promise<boolean> {
	const runtime = new Runtime<void>({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule }) },
	});
	let timer: ReturnType<typeof setTimeout> | undefined;
	let fired = false;

	function countDown(n: number): EffectOutput<void, never> {
		timer ??= setTimeout(() => {
			fired = true;
		}, 0);
		if (n === 0) return Ready(miniResult.Ok(undefined));
		return Deferred(() => countDown(n - 1));
	}

	const work = new Effect<void, void, never>(() => countDown(5000));
	const ended = Array.from({ length: fibers }, () => {
		return new Promise<void>((resolve) => {
			fork(runtime, work).join(() => resolve());
		});
	});
	await Promise.all(ended);
	const firedInTime = fired;
	clearTimeout(timer);
	return firedInTime;
}

/** Whether a timer set first fires while one fiber awaits in a loop. */
async function timerFiresWhileAwaiting(schedule: ScheduleFn): Promise<boolean> {
	const runtime = new Runtime<void>({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule }) },
	});
	let fired = false;
	const timer = setTimeout(() => {
		fired = true;
	}, 0);

	function awaitUntilFired(awaits: number): EffectOutput<void, never> {
		if (fired || awaits === 5000) return Ready(miniResult.Ok(undefined));
		return Async((resolve) => {
			Promise.resolve().then(() => resolve(awaitUntilFired(awaits + 1)));
		});
	}

	const work = new Effect<void, void, never>(() => awaitUntilFired(0));
	await new Promise<void>((resolve) => {
		fork(runtime, work).join(() => resolve());
	});
	const firedInTime = fired;
	clearTimeout(timer);
	return firedInTime;
}

assertEquals(
	[
		await timerFiresWhileAwaiting(microtask()),
		await timerFiresWhileAwaiting(adaptive()),
		await timerFiresWhileAwaiting(batched()),
	],
	[false, true, true],
	"adaptive and batched should let a timer fire while a fiber awaits in a loop",
);

assertEquals(
	[
		await timerFires({ schedule: microtask(), fibers: 1 }),
		await timerFires({ schedule: adaptive(), fibers: 1 }),
		await timerFires({ schedule: adaptive(), fibers: 16 }),
		await timerFires({ schedule: batched(), fibers: 64 }),
	],
	[false, true, false, false],
	"adaptive and batched should starve the timer only under load",
);

assertEquals(
	[
		await timerFires({ schedule: macrotask(), fibers: 64 }),
		await timerFires({
			schedule: adaptive({ busyThreshold: 64 }),
			fibers: 16,
		}),
	],
	[true, true],
	"macrotask, or a threshold above the load, should let it fire",
);
```

### The page freezes on macrotask

You see: a long freeze with many busy fibers, on a schedule that does yield.

What went wrong: the two budgets multiply. The scheduler's counts _tasks_, and a
task is a fiber's whole turn. With the defaults, one turn is up to 128 fibers of
1024 steps each: 131,072 steps before the event loop gets a look.

Fix: lower one of them. The product is what counts.

```ts
import { assertEquals } from "@std/assert";
import { Async, Deferred, Ready } from "@sekhmet/effect/continuation";
import { Effect, type EffectOutput } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { macrotask, Scheduler } from "@sekhmet/effect/scheduler";
import * as miniResult from "@sekhmet/enum/result/mini";

/** How many steps run before a timer set in the first one. */
async function stepsBeforeTimer({
	tasksPerTurn,
	stepsPerTask,
}: {
	tasksPerTurn: number;
	stepsPerTask: number;
}): Promise<number> {
	const scheduler = new Scheduler({
		schedule: macrotask(),
		stepBudget: tasksPerTurn,
	});
	const runtime = new Runtime<void>({
		input: undefined,
		config: { scheduler, fiberConfig: { stepBudget: stepsPerTask } },
	});
	let steps = 0;
	let atTimer: number | undefined;

	function countDown(n: number): EffectOutput<void, never> {
		steps++;
		if (steps === 1) {
			setTimeout(() => {
				atTimer = steps;
			}, 0);
		}
		if (n === 0 || atTimer !== undefined) {
			return Ready(miniResult.Ok(undefined));
		}
		return Deferred(() => countDown(n - 1));
	}

	const work = new Effect<void, void, never>(() => countDown(2000));
	const ended = Array.from({ length: 128 }, () => {
		return new Promise<void>((resolve) => {
			fork(runtime, work).join(() => resolve());
		});
	});
	await Promise.all(ended);
	return atTimer ?? steps;
}

assertEquals(
	await stepsBeforeTimer({ tasksPerTurn: 128, stepsPerTask: 1024 }),
	131_072,
	"with the defaults a whole turn should run first",
);

assertEquals(
	await stepsBeforeTimer({ tasksPerTurn: 8, stepsPerTask: 128 }),
	1024,
	"smaller budgets should make a shorter turn",
);
```

### One fiber holds up the others

You see: a short fiber that ends after a long one which started first.

What went wrong: a fiber gives way only at its step budget, which is 1024 steps
unless you set it. With `Infinity` it never does. And one step is never
interrupted, so a `map` callback that runs for a second holds everything up for a
second, whatever the budget.

Fix: keep a finite budget, and split a long callback into steps with `Deferred`.

```ts
import { assertEquals } from "@std/assert";
import { Async, Deferred, Ready } from "@sekhmet/effect/continuation";
import { Effect, type EffectOutput, Success } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { microtask, Scheduler } from "@sekhmet/effect/scheduler";
import * as miniResult from "@sekhmet/enum/result/mini";

function countDown(n: number): EffectOutput<string, never> {
	if (n === 0) return Ready(miniResult.Ok("long"));
	return Deferred(() => countDown(n - 1));
}

async function endingOrder(stepBudget: number): Promise<string[]> {
	const runtime = new Runtime<void>({
		input: undefined,
		config: {
			scheduler: new Scheduler({ schedule: microtask() }),
			fiberConfig: { stepBudget },
		},
	});
	const long = new Effect<void, string, never>(() => countDown(5000));
	const order: string[] = [];
	const ended = [long, Success("short")].map((effect) => {
		return new Promise<void>((resolve) => {
			fork(runtime, effect).join((result) => {
				order.push(result.unwrap());
				resolve();
			});
		});
	});
	await Promise.all(ended);
	return order;
}

assertEquals(
	await endingOrder(Infinity),
	["long", "short"],
	"with no budget the long fiber should finish first",
);

assertEquals(
	await endingOrder(1024),
	["short", "long"],
	"with one the short fiber should get its turn",
);
```

### A step budget of 0 panics

You see: `a fiber's stepBudget must be a positive integer or Infinity, got 0` (or
`a scheduler's`), from `new Runtime` or `new Scheduler`.

What went wrong: the budget came from a sum that gave 0, a fraction or `NaN`. It
panics because such a budget would loop for ever and do no work.

Fix: round, and take at least 1.

```ts
import { assertEquals, assertThrows } from "@std/assert";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";

const tasks = 3;
const workers = 8;

assertThrows(
	() => {
		return new Scheduler({
			schedule: sync(),
			stepBudget: Math.floor(tasks / workers),
		});
	},
	Error,
	"must be a positive integer or Infinity, got 0",
	"a budget of 0 should be refused",
);

const scheduler = new Scheduler({
	schedule: sync(),
	stepBudget: Math.max(1, Math.floor(tasks / workers)),
});
const ran: string[] = [];
scheduler.run(() => ran.push("task"));

assertEquals(ran, ["task"], "a budget of 1 should run");
```

### A loop takes seconds

You see: a loop of a few thousand small steps takes seconds on `macrotask()`.

What went wrong: the fiber's step budget is too small, so nearly every step waits
for a turn of its own, and on `macrotask()` a turn is a timer. One run of 2000
steps on Deno took 5014 ms with a budget of 1, 321 ms with 16, and 6 ms with 1024.

Fix: raise the fiber's budget, or leave it out. Count turns rather than
milliseconds, since a schedule function is called once for each:

```ts
import { assert, assertEquals } from "@std/assert";
import { Async, Deferred, Ready } from "@sekhmet/effect/continuation";
import { Effect, type EffectOutput } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler } from "@sekhmet/effect/scheduler";
import * as miniResult from "@sekhmet/enum/result/mini";

function countDown(n: number): EffectOutput<void, never> {
	if (n === 0) return Ready(miniResult.Ok(undefined));
	return Deferred(() => countDown(n - 1));
}

function turnsFor(stepBudget: number): number {
	let turns = 0;
	const scheduler = new Scheduler({
		schedule: (runStep) => {
			turns++;
			runStep();
		},
	});
	const runtime = new Runtime<void>({
		input: undefined,
		config: { scheduler, fiberConfig: { stepBudget } },
	});
	fork(runtime, new Effect<void, void, never>(() => countDown(2000)));
	return turns;
}

assert(turnsFor(1) > 2000, "a budget of 1 should take a turn for each step");
assertEquals(turnsFor(1024), 2, "the default budget should take two turns");
```

## Types that don't fit

### A step cannot read its input

You see: `Type 'Config' is not assignable to type 'void'`.

What went wrong: the step was declared `Effect<void, …>`, which says it must be
given `undefined`. `joinEffect` returns one of those too, which isn't your mistake
but a **known bug**: [#258](https://github.com/ben-laird/sekhmet/issues/258).

Fix: an effect that reads nothing takes `unknown`, which fits under any input.
Leave the annotation off `Success` and `Failure`: that is what they infer. Until
#258 is fixed, give a `joinEffect` its input yourself.

```ts
import { assertEquals } from "@std/assert";
import { Ready } from "@sekhmet/effect/continuation";
import { Effect, Success } from "@sekhmet/effect/effect";
import { type Fiber, fork } from "@sekhmet/effect/fiber";
import type { FiberError } from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Ok } from "@sekhmet/enum/result";
import * as miniResult from "@sekhmet/enum/result/mini";
import { getStructParams } from "@sekhmet/primordials/struct";

interface Config {
	readonly name: string;
}
const readName = new Effect<Config, string, never>((config) => {
	return Ready(miniResult.Ok(config.name));
});

const takesVoid = new Effect<void, number, never>(() => {
	return Ready(miniResult.Ok(1));
});
// @ts-expect-error Type 'Config' is not assignable to type 'void'
readName.andThen(() => takesVoid);

// The fix
const takesAnything = new Effect<unknown, number, never>(() => {
	return Ready(miniResult.Ok(1));
});

function joinAnywhere<I, T, E>(
	fiber: Fiber<I, T, E>,
): Effect<unknown, T, FiberError<E>> {
	return new Effect<unknown, T, FiberError<E>>((_input, ctx) => {
		return getStructParams(fiber.joinEffect())(undefined, ctx);
	});
}

const runtime = new Runtime<Config>({
	input: { name: "Ada" },
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});
const other = fork(runtime, Success(2));

// @ts-expect-error Type 'Config' is not assignable to type 'void' (the bug)
readName.andThen(() => other.joinEffect());

const results: unknown[] = [];
fork(
	runtime,
	readName.andThen(() => takesAnything),
).join((result) => results.push(result));
fork(
	runtime,
	readName.andThen(() => joinAnywhere(other)),
).join((result) => results.push(result));

assertEquals(
	results,
	[Ok(1), Ok(2)],
	"both steps should run on a runtime that gives a Config",
);
```

If the step _does_ read its input, check which input it gets: `and` and `or` pass
it the value or the error, and `andThen` and `orElse` the runtime's input. With
those two, a step may read more of the input than the one before, and the whole
chain then needs it; two unrelated inputs are a type error.

### Two errors do not unify

You see: `Type 'Offline' is not assignable to type 'NotFound'`, from `andThen`,
`and` or `zip`. From `zip`, also `Type 'Offline' is not assignable to type
'never'`. Or `Type 'number' is not assignable to type 'string'`, from `orElse` or
`or`, whose two _values_ don't fit.

What went wrong: the effect you call the method on decides the type, and the next
step must fit it. The two are never joined into a union, not even two string
literals. There is one exception: an effect that can't fail (its error is `never`)
takes its error from the step you give `andThen` or `and`, and one that can't
succeed its value from `orElse` or `or`. `zip` has no such exception, so a left
side that can't fail refuses a right side that can.

Fix: say the wider type first, on the effect you start from. Annotate it, name the
type in the call, or map the errors to one type with `mapError`.

```ts
import { assertEquals } from "@std/assert";
import { type Effect, Failure, Success } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Failed } from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Err } from "@sekhmet/enum/result";

class NotFound {
	readonly kind = "NotFound";
}
class Offline {
	readonly kind = "Offline";
}
const find: Effect<unknown, string, NotFound> = Success("Ada");
const send: Effect<unknown, string, Offline> = Failure(new Offline());

// @ts-expect-error Offline isn't NotFound
find.andThen(() => send);
// @ts-expect-error Offline isn't never
Success(1).zip(send);
// @ts-expect-error a number isn't a string
find.orElse(() => Success(0));

// The fix: an annotation, the type in the call, or mapError
const findWide: Effect<unknown, string, NotFound | Offline> = find;
const sent = findWide.andThen(() => send);

const sentToo = find.andThen<string, unknown, NotFound | Offline>(() => send);

const named = find
	.mapError((error): string => error.kind)
	.andThen(() => send.mapError((error): string => error.kind));
// {}

const one: Effect<unknown, number, Offline> = Success(1);
const zipped = one.zip(send);

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});
const results: unknown[] = [];
fork(runtime, sent).join((result) => results.push(result));
fork(runtime, sentToo).join((result) => results.push(result));
fork(runtime, named).join((result) => results.push(result));
fork(runtime, zipped).join((result) => results.push(result));

assertEquals(
	results,
	[
		Err(Failed(new Offline())),
		Err(Failed(new Offline())),
		Err(Failed("Offline")),
		Err(Failed(new Offline())),
	],
	"each chain should fail with the second effect's error",
);
```

### The error type is unknown

You see: the error is `unknown`, and you can't match it in `orElse`.

What went wrong: it came from a promise, which may reject with anything. Or it
came from an inline `firstStep`, which
[needs an annotation](./continuations.md#chained-you-must-see-a-result-first).

Fix: turn the reason into an error of yours where it enters, with `mapError`.

```ts
import { assertEquals } from "@std/assert";
import { Effect, Failure, Success } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Ok } from "@sekhmet/enum/result";

/** Stands for an effect made from a promise. */
const request: Effect<unknown, string, unknown> = Failure(
	new TypeError("failed to fetch"),
);

// @ts-expect-error the error is of type 'unknown'
request.orElse((error) => Success(error.kind));

// The fix
type RequestError = { readonly kind: "offline" | "other" };
const typed = request.mapError((reason): RequestError => {
	if (reason instanceof TypeError) return { kind: "offline" };
	return { kind: "other" };
});
const recovered = typed.orElse((error) => Success(error.kind));

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});
const results: unknown[] = [];
fork(runtime, recovered).join((result) => results.push(result));

assertEquals(results, [Ok("offline")], "orElse should read the typed error");
```

### An async function is a type error

You see: `Type 'Promise<void>' is not assignable to type 'Cancellation'`, or
`Property '[struct]' is missing in type 'Promise<…>'`.

What went wrong: an effect's function, the function you give `Async` and the
callback you give `andThen` all have to answer now. An `async` one answers with a
promise.

Fix: call `then` inside an `Async`, with both callbacks.

```ts
import { assertEquals } from "@std/assert";
import { Async, Ready } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { Failed } from "@sekhmet/effect/effect-error";
import { fork } from "@sekhmet/effect/fiber";
import type { FiberError } from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Ok, type Result } from "@sekhmet/enum/result";
import * as miniResult from "@sekhmet/enum/result/mini";

function load(): Promise<number> {
	return Promise.resolve(1);
}

new Effect<void, number, unknown>(() => {
	// @ts-expect-error Type 'Promise<void>' is not assignable to 'Cancellation'
	return Async(async (resolve) => {
		const value = await load();
		resolve(Ready(miniResult.Ok(value)));
	});
});

// The fix
const loaded = new Effect<void, number, unknown>(() => {
	return Async((resolve) => {
		load().then(
			(value) => resolve(Ready(miniResult.Ok(value))),
			(reason: unknown) => {
				resolve(Ready(miniResult.Err(Failed(reason))));
			},
		);
	});
});

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});
const result = await new Promise<Result<number, FiberError<unknown>>>(
	(resolve) => {
		fork(runtime, loaded).join(resolve);
	},
);

assertEquals(result, Ok(1), "the effect should load the value");
```

### A method is missing

You see: `Property 'cancel' does not exist on type 'Fiber<…>'`, or the same of an
`EffectResult<…>` or a `FiberResult<…>`. Or `Type 'FiberError<…>' is missing the
following properties from type 'FiberError<…>'`. Or a test says two equal results
differ.

What went wrong: you have a [mini](../../../docs/glossary.md#main-and-mini) value,
which has no methods, where you want a main one. `fork`, `join` and `joinEffect`
hand out main values. These are mini:

- the `Fiber` that `ctx.fork` hands out
- the `result` in a `nextStep`
- what a `match` on a `FiberState` hands its arms
- whatever you annotate with `FiberResult`, which names the mini types

A main value fits where a mini one is asked for, and never the other way. The two
are never equal in `assertEquals`, since their classes differ.

Fix: convert a mini value with the main class's `fromMini`, or use mini functions
on it. Name a fiber's result `Result<T, FiberError<E>>`, with the main types. In a
test, compare it with the main `Ok` and `Err`, as in
[testing effects](./testing.md#the-smallest-test).

```ts
import { assertEquals, assertNotEquals, assertThrows } from "@std/assert";
import { Chained, Ready } from "@sekhmet/effect/continuation";
import { Effect, Failure, Success } from "@sekhmet/effect/effect";
import { Fiber, fork } from "@sekhmet/effect/fiber";
import {
	Cancelled,
	type FiberError,
	type FiberResult,
} from "@sekhmet/effect/fiber-error";
import * as miniFiberError from "@sekhmet/effect/fiber-error/mini";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Ok, type Result } from "@sekhmet/enum/result";
import * as miniResult from "@sekhmet/enum/result/mini";
import { getStructParams } from "@sekhmet/primordials/struct";

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});

// The Fiber that ctx.fork hands out
const cancelsItsChild = new Effect<void, string, never>((_input, ctx) => {
	const child = ctx.fork(Success(1), undefined);
	// @ts-expect-error Property 'cancel' does not exist
	assertThrows(() => child.cancel(), TypeError, "", "there is no method");

	Fiber.fromMini(child).cancel(); // the fix
	return Ready(miniResult.Ok("cancelled"));
});

// The result in a nextStep
const addsOne = new Effect<void, number, never>((input, ctx) => {
	return Chained({
		firstStep: () => getStructParams(Success(1))(input, ctx),
		nextStep: (result) => {
			// @ts-expect-error Property 'isOk' does not exist
			assertThrows(() => result.isOk(), TypeError, "", "there is no method");

			return Ready(miniResult.map(result, (n) => n + 1)); // the fix
		},
	});
});

const results: unknown[] = [];
fork(runtime, cancelsItsChild).join((result) => results.push(result));
fork(runtime, addsOne).join((result) => results.push(result));

assertNotEquals(
	results,
	[miniResult.Ok("cancelled"), miniResult.Ok(2)],
	"main results should not equal mini ones",
);
assertEquals(results, [Ok("cancelled"), Ok(2)], "main ones should"); // the fix

// What you annotate with FiberResult
const typedMini: FiberResult<number, never>[] = [];
const typedMain: Result<number, FiberError<never>>[] = []; // the fix
const fiber = fork(runtime, Success(1));
fiber.join((result) => {
	typedMini.push(result);
	typedMain.push(result);
});
// @ts-expect-error Property 'unwrap' does not exist on type 'FiberResult<…>'
typedMini[0]?.unwrap();

assertEquals(typedMain[0]?.unwrap(), 1, "the main type should have unwrap");

// A mini error where joinEffect's main one is asked for
const joined = fiber.joinEffect();
// @ts-expect-error 'FiberError<never>' is missing the following properties
joined.andThen(() => Failure(miniFiberError.Cancelled<never>()));
joined.andThen(() => Failure(Cancelled<never>())); // the fix
```

### The wrong Failed

You see: `Type 'FiberError<string>' is not assignable to type
'EffectError<string>'`.

What went wrong: there are two. An effect fails with `effect-error`'s `Failed`. A
fiber reports `fiber-error`'s. The package root exports neither, so your editor
offers both.

Fix: inside an effect, import `Failed` from `@sekhmet/effect/effect-error`. To
read a fiber's result, use `@sekhmet/effect/fiber-error`.

```ts
import { assertEquals } from "@std/assert";
import { Ready } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { Failed } from "@sekhmet/effect/effect-error";
import { fork } from "@sekhmet/effect/fiber";
import * as fiberError from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Err } from "@sekhmet/enum/result";
import * as miniResult from "@sekhmet/enum/result/mini";

// @ts-expect-error FiberError is not assignable to EffectError
new Effect<void, number, string>(() => {
	return Ready(miniResult.Err(fiberError.Failed("offline")));
});

// The fix
const fails = new Effect<void, number, string>(() => {
	return Ready(miniResult.Err(Failed("offline")));
});

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});
const results: unknown[] = [];
fork(runtime, fails).join((result) => results.push(result));

assertEquals(
	results,
	[Err(fiberError.Failed("offline"))],
	"the fiber should report its own Failed",
);
```

### A state you saved changes

**Planned change:** [#209](https://github.com/ben-laird/sekhmet/issues/209).

You see: a state you kept says `Suspended`, then `Complete`.

What went wrong: a fiber's state and a scheduler's are changed in place, so what
you kept is always the current one. What a predicate told you holds only until the
next step.

Fix: copy out what you need when you read it. To hear of the end, use `join`
instead of looking at the state.

```ts
import { assertEquals } from "@std/assert";
import { Async, Ready } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { FiberState } from "@sekhmet/effect/fiber-state";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import * as miniResult from "@sekhmet/enum/result/mini";
import { getStructParams } from "@sekhmet/primordials/struct";

const callbacks: (() => void)[] = [];
const waiting = new Effect<void, number, never>(() => {
	return Async((resolve) => {
		callbacks.push(() => resolve(Ready(miniResult.Ok(1))));
	});
});
const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});
const fiber = fork(runtime, waiting);

const kept = FiberState.fromMini(getStructParams(fiber).fiberState);
const wasSuspended = kept.isSuspended(); // the fix: copy it out
callbacks[0]?.();

assertEquals(kept.isSuspended(), false, "the state kept should have changed");
assertEquals(wasSuspended, true, "the copy should say what it was");
```

## Stack and memory

### Building the effect overflows the stack

You see: `RangeError: Maximum call stack size exceeded` before any fork.

What went wrong: a function that returns an effect calls itself while it builds.
`and`, `or` and `zip` take an effect, so their argument is built first, for ever.
`andThen` and `orElse` take a function, which is called only when that step runs.

Fix: put the call inside `andThen` or `orElse`. (If the overflow is in a running
fiber, as `Panicked(RangeError)`, an effect's function calls itself directly: see
[recursion](./continuations.md#recursion).)

```ts
import { assertEquals, assertThrows } from "@std/assert";
import { type Effect, Failure, Success } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Ok } from "@sekhmet/enum/result";

let tries = 0;
function attempt(): Effect<unknown, number, string> {
	tries++;
	if (tries < 100_000) return Failure("again");
	return Success(tries);
}

function retryWrong(): Effect<unknown, number, string> {
	return attempt().or(retryWrong());
}
assertThrows(
	() => retryWrong(),
	RangeError,
	"call stack",
	"building should never end",
);

// The fix
tries = 0;
function retry(): Effect<unknown, number, string> {
	return attempt().orElse(() => retry());
}

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});
const results: unknown[] = [];
fork(runtime, retry()).join((result) => results.push(result));

assertEquals(
	results,
	[Ok(100_000)],
	"each try should be built when the one before has failed",
);
```

### Memory grows with each round of a loop

You see: a loop that runs for a long time uses more and more memory.

What went wrong: the recursive call has an operator after it. Each round then
waits for the next one to come back, so every round is kept. This one, over a
million rounds on Deno, held 829 MB at the end, against 5 MB without the last
`map`:

```ts ignore
function loop(): Effect<void, number, never> {
	const round = tick.andThen((n) => (n === LAST ? Success(n) : loop()));
	return round.map((n) => n); // every round waits here
}
```

Fix: make the recursive call the last thing. Put what comes after it inside the
round, or after the whole loop:

```ts
import { assertEquals } from "@std/assert";
import { Ready } from "@sekhmet/effect/continuation";
import { Effect, Success } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Ok } from "@sekhmet/enum/result";
import * as miniResult from "@sekhmet/enum/result/mini";

const LAST = 100_000;

let ticks = 0;
const tick = new Effect<void, number, never>(() => {
	ticks++;
	return Ready(miniResult.Ok(ticks));
});

function loop(): Effect<void, number, never> {
	return tick.andThen((n): Effect<void, number, never> => {
		if (n === LAST) return Success(n);
		return loop();
	});
}

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});
const results: unknown[] = [];
fork(
	runtime,
	loop().map((n) => `${n} rounds`), // once, after the loop
).join((result) => results.push(result));

assertEquals(
	results,
	[Ok("100000 rounds")],
	"the loop should end with one map after it",
);
```

### Memory grows on a long-lived fiber

**Known bug:** [#217](https://github.com/ben-laird/sekhmet/issues/217).

You see: a fiber that lives long, and is joined by many short ones, uses more and
more memory.

What went wrong: `joinEffect` leaves a callback on the fiber, and cancelling the
one that waits doesn't take it off. `fiber.join` can't be undone either.

Until it is fixed: join the fiber once, and keep the list of waiters yourself.

```ts
import { assertEquals } from "@std/assert";
import { Async, Ready } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { Failed } from "@sekhmet/effect/effect-error";
import { type Fiber, fork } from "@sekhmet/effect/fiber";
import type { FiberError } from "@sekhmet/effect/fiber-error";
import { FiberState } from "@sekhmet/effect/fiber-state";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Ok, type Result } from "@sekhmet/enum/result";
import * as miniResult from "@sekhmet/enum/result/mini";
import { getStructParams } from "@sekhmet/primordials/struct";

/** Joins the fiber once. Run the effect it returns as often as you like. */
function joinOnce<I, T, E>(
	fiber: Fiber<I, T, E>,
): Effect<unknown, T, FiberError<E>> {
	const waiters = new Set<(result: Result<T, FiberError<E>>) => void>();
	let ended: Result<T, FiberError<E>> | undefined;
	fiber.join((result) => {
		ended = result;
		for (const wake of waiters) wake(result);
		waiters.clear();
	});

	return new Effect<unknown, T, FiberError<E>>(() => {
		return Async((resolve) => {
			const wake = (result: Result<T, FiberError<E>>) => {
				resolve(Ready(miniResult.mapErr(result, (error) => Failed(error))));
			};
			if (ended === undefined) {
				waiters.add(wake);
			} else {
				wake(ended);
			}

			return () => waiters.delete(wake);
		});
	});
}

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});
const callbacks: (() => void)[] = [];
const work = new Effect<void, number, never>(() => {
	return Async((resolve) => {
		callbacks.push(() => resolve(Ready(miniResult.Ok(1))));
	});
});
function callbacksOn<I, T, E>(fiber: Fiber<I, T, E>): number {
	const state = FiberState.fromMini(getStructParams(fiber).fiberState);
	return state.suspended().unwrap().finalizers.length;
}

const leaky = fork(runtime, work);
for (let i = 0; i < 10; i++) fork(runtime, leaky.joinEffect()).cancel();

assertEquals(callbacksOn(leaky), 10, "each waiter should be kept (the bug)");

const shared = fork(runtime, work);
const join = joinOnce(shared);
for (let i = 0; i < 10; i++) fork(runtime, join).cancel();

assertEquals(callbacksOn(shared), 1, "joinOnce should leave one callback");

const results: unknown[] = [];
fork(runtime, join).join((result) => results.push(result));
callbacks[1]?.();
fork(runtime, join).join((result) => results.push(result));

assertEquals(
	results,
	[Ok(1), Ok(1)],
	"waiters before and after the end should get its result",
);
```
