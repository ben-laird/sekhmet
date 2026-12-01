---
kind: how-to
---

# Choose a continuation

How to write an effect by hand: which of `Ready`, `Deferred`, `Async` and
`Chained` to return, what goes wrong with each, and how to build an operator the
package doesn't have. It assumes you have read
[getting started](./getting-started.md).

Most code never needs this page. First check
[which operator already does this](#which-operator-already-does-this).

## What a continuation is

A fiber runs an effect one step at a time. It calls a function of yours, and what
that function returns tells it how to continue: that is a **continuation**. It is
either the answer, or a note that says what to do next. The fiber does what the
note says, gets another continuation, and goes on until it gets an answer. There
are four:

| Return                             | When                                                  | Closest thing in promise code |
| ---------------------------------- | ----------------------------------------------------- | ----------------------------- |
| `Ready(result)`                    | you have the answer                                   | `return value`                |
| `Deferred(() => next)`             | there is more to do, and its result **is** the answer | `return work()`               |
| `Async((resolve) => cleanup)`      | something outside will call you back                  | `new Promise(…)`              |
| `Chained({ firstStep, nextStep })` | you must **see** a result before you decide           | `work().then(next, next)`     |

`Deferred` and `Chained` are the pair to keep apart, since both put work off:

- `Deferred`: hand over, and forget. Whatever comes back is the answer.
- `Chained`: hand over, and get the result back. `nextStep` receives it and
  decides.

An effect is a function `(input, ctx) => Continuation` inside `new Effect(…)`. To
run one effect from another, take its function out with `getStructParams` and
call it with an input and a `ctx`. The result inside a continuation is a mini
`Result`, so the examples build it with `miniResult.Ok` and `miniResult.Err`. The
result a fiber's `join` hands you is a main one, which they compare with `Ok` and
`Err`.

## Ready: you have the answer

`Ready` holds `Ok(value)` or `Err(Failed(error))`. Here the function looks at its
input and answers at once:

```ts
import { assertEquals } from "@std/assert";
import { Ready } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { Failed } from "@sekhmet/effect/effect-error";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import * as miniResult from "@sekhmet/enum/result/mini";
import { Ok } from "@sekhmet/enum/result";

interface Settings {
	readonly port?: number;
}

const readPort = new Effect<Settings, number, string>((settings) => {
	if (settings.port === undefined) {
		return Ready(miniResult.Err(Failed("no port")));
	}

	return Ready(miniResult.Ok(settings.port));
});

const runtime = new Runtime<Settings>({
	input: { port: 8080 },
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});

const results: unknown[] = [];
fork(runtime, readPort).join((result) => results.push(result));

assertEquals(
	results,
	[Ok(8080)],
	"the effect should answer with the port it was given",
);
```

Return `Err(Failed(error))` for a failure the caller should handle. A `throw` is
a bug instead: the fiber ends `Panicked`, and `orElse` never sees it.

### The mistake: working while you build

`Success(work())` calls `work` when you build the effect, once, rather than each
time a fiber runs it:

```ts
import { assertEquals } from "@std/assert";
import { Ready } from "@sekhmet/effect/continuation";
import { Effect, Success } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import * as miniResult from "@sekhmet/enum/result/mini";

let lastId = 0;
function nextId(): number {
	lastId++;
	return lastId;
}

const tooEarly = Success(nextId());
const eachRun = new Effect<void, number, never>(() => {
	return Ready(miniResult.Ok(nextId()));
});

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});

const ids: unknown[] = [];
for (const effect of [tooEarly, tooEarly, eachRun, eachRun]) {
	fork(runtime, effect).join((result) => ids.push(result.unwrap()));
}

assertEquals(
	ids,
	[1, 1, 2, 3],
	"only the effect that works when it runs should give a new id each time",
);
```

## Deferred: more to do, and its result is the answer

`Deferred(() => next)` ends this step and runs `next` in another. Use it for a
loop. This one counts how many Collatz steps a number takes to reach 1:

```ts
import { assertEquals } from "@std/assert";
import { Deferred, Ready } from "@sekhmet/effect/continuation";
import { Effect, type EffectOutput } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import * as miniResult from "@sekhmet/enum/result/mini";
import { Ok } from "@sekhmet/enum/result";

function collatz({
	n,
	steps,
}: {
	n: number;
	steps: number;
}): EffectOutput<number, never> {
	if (n === 1) return Ready(miniResult.Ok(steps));

	const next = n % 2 === 0 ? n / 2 : 3 * n + 1;
	return Deferred(() => collatz({ n: next, steps: steps + 1 }));
}

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});

const results: unknown[] = [];
const work = new Effect<void, number, never>(() => {
	return collatz({ n: 27, steps: 0 });
});
fork(runtime, work).join((result) => results.push(result));

assertEquals(
	results,
	[Ok(111)],
	"the loop should answer with what its last step returned",
);
```

`Deferred` does not let timers or promises run. It is only a step boundary: a
place where the fiber may be cancelled, or may use up its step budget and
reschedule itself. On `sync()` a `Deferred` loop that never ends means `fork`
never returns; on `microtask()`, timers never fire.

### The mistake: expecting to be there when it runs

The function that returned the `Deferred` has finished by the time the step
runs, so a `try` around it catches nothing:

```ts
import { assertEquals } from "@std/assert";
import { Deferred, Ready } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import * as miniResult from "@sekhmet/enum/result/mini";
import { Panicked } from "@sekhmet/effect/fiber-error";
import { Err } from "@sekhmet/enum/result";

const boom = new Error("boom");

const uncaught = new Effect<void, string, never>(() => {
	try {
		return Deferred(() => {
			throw boom;
		});
	} catch {
		return Ready(miniResult.Ok("fallback"));
	}
});

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});

const results: unknown[] = [];
fork(runtime, uncaught).join((result) => results.push(result));

assertEquals(
	results,
	[Err(Panicked(boom))],
	"the throw should reach the fiber, past the catch that had already returned",
);
```

If you need to know how the work ended, you need [`Chained`](#chained-you-must-see-a-result-first).

## Async: something outside will call you back

The function you give `Async` starts the outside work and keeps `resolve`. When
the work is done, call `resolve` with the **next continuation**, often a `Ready`.
Return a cleanup that stops the work. Here a promise that takes an `AbortSignal`
becomes an effect:

```ts
import { assertEquals } from "@std/assert";
import { Async, Ready } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { Failed } from "@sekhmet/effect/effect-error";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import * as miniResult from "@sekhmet/enum/result/mini";
import { Cancelled, type FiberError } from "@sekhmet/effect/fiber-error";
import { Err, Ok, type Result } from "@sekhmet/enum/result";

function fromAbortable<T>(
	start: (signal: AbortSignal) => Promise<T>,
): Effect<void, T, unknown> {
	return new Effect<void, T, unknown>(() => {
		return Async((resolve) => {
			const controller = new AbortController();
			start(controller.signal).then(
				(value) => resolve(Ready(miniResult.Ok(value))),
				(reason: unknown) => {
					resolve(Ready(miniResult.Err(Failed(reason))));
				},
			);

			return () => controller.abort(); // runs on cancel
		});
	});
}

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});

const result = await new Promise<Result<number, FiberError<unknown>>>(
	(resolve) => {
		fork(
			runtime,
			fromAbortable(() => Promise.resolve(3)),
		).join(resolve);
	},
);

assertEquals(
	result,
	Ok(3),
	"the effect should succeed with the promise's value",
);

// Cancelling the fiber aborts the work it waits on
const aborted: string[] = [];
const fiber = fork(
	runtime,
	fromAbortable((signal) => {
		return new Promise<number>((_resolve, reject) => {
			signal.addEventListener("abort", () => {
				aborted.push("aborted");
				reject(signal.reason);
			});
		});
	}),
);
const results: unknown[] = [];
fiber.join((end) => results.push(end));
fiber.cancel();

assertEquals(aborted, ["aborted"], "cancelling should abort the request");

assertEquals(
	results,
	[Err(Cancelled())],
	"the late rejection should be ignored, since the fiber is complete",
);
```

Four rules:

- **Call `resolve` on every path.** A fiber whose `resolve` is never called waits
  until someone cancels it.
- **Only the first call counts.** Later calls are ignored, and so is one after a
  cancel.
- **The function isn't `async`.** What it returns is the cleanup, and a promise
  isn't one, so this is a type error. Use `then`, with both callbacks.
- **Nothing catches a throw in a callback.** The fiber catches what the function
  throws while it starts the work. A timer's callback runs later, outside the
  fiber: a throw there is an uncaught error, and the fiber goes on waiting. Put
  code that can throw in the step you resolve with: `resolve(Deferred(() => …))`.

### The mistake: no cleanup

Cancelling ends the fiber, not the work it started. Without a cleanup the work
goes on:

```ts
import { assertEquals } from "@std/assert";
import { Async, Ready } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import * as miniResult from "@sekhmet/enum/result/mini";
import { Cancelled } from "@sekhmet/effect/fiber-error";
import { Err } from "@sekhmet/enum/result";

const outbox: string[] = [];
const timers = new Set<() => void>(); // stands for setTimeout

const sendLater = new Effect<void, string, never>(() => {
	return Async((resolve) => {
		timers.add(() => {
			outbox.push("email");
			resolve(Ready(miniResult.Ok("sent")));
		});
	});
});

const sendLaterUnlessCancelled = new Effect<void, string, never>(() => {
	return Async((resolve) => {
		const send = () => {
			outbox.push("email, after a cleanup");
			resolve(Ready(miniResult.Ok("sent")));
		};
		timers.add(send);

		return () => timers.delete(send);
	});
});

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});

const results: unknown[] = [];
for (const effect of [sendLater, sendLaterUnlessCancelled]) {
	const fiber = fork(runtime, effect);
	fiber.join((result) => results.push(result));
	fiber.cancel();
}
for (const fire of timers) fire();

assertEquals(
	results,
	[Err(Cancelled()), Err(Cancelled())],
	"both fibers should end cancelled",
);

assertEquals(
	outbox,
	["email"],
	"the effect with no cleanup should still send its email",
);
```

## Chained: you must see a result first

`Chained` runs `firstStep` to its end, however many steps that takes, and calls
`nextStep` with how it ended. `nextStep` gets three outcomes: the value, the
typed failure, and the exception. This effect falls back when work throws, which
no built-in operator does:

```ts
import { assertEquals } from "@std/assert";
import { Chained, Ready } from "@sekhmet/effect/continuation";
import { Effect, Failure, Success } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import * as miniEnum from "@sekhmet/enum/core/mini";
import * as miniResult from "@sekhmet/enum/result/mini";
import { getStructParams } from "@sekhmet/primordials/struct";
import { Failed } from "@sekhmet/effect/fiber-error";
import { Err, Ok } from "@sekhmet/enum/result";

function recoverThrow<I, T, E>({
	work,
	value,
}: {
	work: Effect<I, T, E>;
	value: T;
}): Effect<I, T, E> {
	return new Effect<I, T, E>((input, ctx) => {
		return Chained({
			firstStep: () => getStructParams(work)(input, ctx),
			nextStep: (result) => {
				return miniEnum.match(result)({
					Ok: () => Ready(result),
					Err: (error) => {
						return miniEnum.match(error)({
							Failed: () => Ready(result),
							ExceptionOccurred: () => Ready(miniResult.Ok(value)),
						});
					},
				});
			},
		});
	});
}

function throws(): number {
	throw new Error("boom");
}

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});

const results: unknown[] = [];
const works: Effect<void, number, string>[] = [
	Success(1),
	Failure("offline"),
	Success(1).map(throws),
];
for (const work of works) {
	const recovered = recoverThrow({ work, value: 0 });
	fork(runtime, recovered).join((result) => results.push(result));
}

assertEquals(
	results,
	[Ok(1), Err(Failed("offline")), Ok(0)],
	"only the work that threw should fall back",
);
```

What to know about `nextStep`:

- **It never sees a cancel.** A cancelled fiber stops, and the steps that waited
  don't run. See [cancellation](#cancellation-and-cleanup).
- **It doesn't see its own throw.** That goes to the next `Chained` outside it,
  or ends the fiber `Panicked`.
- **It returns a continuation**, so it can answer with `Ready`, or go on to more
  work.
- **Its `result` has the type of the `firstStep`.** One you write inline needs an
  annotation, such as `firstStep: (): EffectOutput<number, never> => …`, or its
  error type is `unknown`.
- **One throw gets past it:** an `Async` function that throws _after_ it called
  `resolve`. That panics the fiber at once, whatever surrounds it.

### The mistake: running the inner effect yourself

Calling an effect's function doesn't run the effect. It takes the first step, and
returns a continuation, which may be a `Deferred`, an `Async` or a `Chained`
rather than a result. Every built-in operator but `zip`, `provide` and
`mapInput` returns a `Chained`, so
this attempt catches what the effect's own function throws, and misses a throw
from a `map`:

```ts
import { assertEquals } from "@std/assert";
import { type Continuation, Ready } from "@sekhmet/effect/continuation";
import { Effect, Success } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import * as miniResult from "@sekhmet/enum/result/mini";
import { getStructParams } from "@sekhmet/primordials/struct";
import { Panicked } from "@sekhmet/effect/fiber-error";
import { Err, Ok } from "@sekhmet/enum/result";

function wrongRecoverThrow<I, T, E>({
	work,
	value,
}: {
	work: Effect<I, T, E>;
	value: T;
}): Effect<I, T, E> {
	return new Effect<I, T, E>((input, ctx) => {
		try {
			return getStructParams(work)(input, ctx); // only the first step
		} catch {
			return Ready(miniResult.Ok(value));
		}
	});
}

const boom = new Error("boom");
function throws(): never {
	throw boom;
}

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});

const results: unknown[] = [];
const works: Effect<void, number, never>[] = [
	new Effect<void, number, never>(throws),
	Success(1).map(throws),
];
for (const work of works) {
	const recovered = wrongRecoverThrow({ work, value: 0 });
	fork(runtime, recovered).join((result) => results.push(result));
}

assertEquals(
	results,
	[Ok(0), Err(Panicked(boom))],
	"a throw after the first step should get past the catch",
);
```

### When you don't need it

A `Chained` whose `nextStep` only hands the result on does nothing, and costs
steps to do it. If the last thing you do is start other work, return that work's
continuation as it is. Wrap it in `Deferred` if it [recurses](#recursion).
All three give the same answer:

| The whole function                                                      | Steps it adds to `work` |
| ----------------------------------------------------------------------- | ----------------------- |
| `return run(input, ctx)`                                                | 0                       |
| `return Deferred(() => run(input, ctx))`                                | 1                       |
| `return Chained({ firstStep: () => run(input, ctx), nextStep: Ready })` | 2                       |

Here `run` is `getStructParams(work)`. The same holds inside a `nextStep`.

## Cancellation and cleanup

A fiber runs an `Async`'s cleanup in one case: the fiber is cancelled while it is
on that `Async`, before it resolved. It runs neither the cleanup of one that
already resolved, nor any `nextStep`:

```ts
import { assertEquals } from "@std/assert";
import { Async, Chained, Ready } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import * as miniResult from "@sekhmet/enum/result/mini";
import { getStructParams } from "@sekhmet/primordials/struct";

const log: string[] = [];

/** Waits for ever, so only a cancel ends it. */
const waiting = new Effect<void, number, never>(() => {
	return Async(() => {
		return () => log.push("waiting: cleanup");
	});
});

/** Resolves at once, so it is done before anyone can cancel it. */
const resolved = new Effect<void, number, never>(() => {
	return Async((resolve) => {
		resolve(Ready(miniResult.Ok(1)));
		return () => log.push("resolved: cleanup");
	});
});

const afterBoth = new Effect<void, number, never>((input, ctx) => {
	return Chained({
		firstStep: () => {
			return getStructParams(resolved.andThen(() => waiting))(input, ctx);
		},
		nextStep: (result) => {
			log.push("next step");
			return Ready(result);
		},
	});
});

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});
fork(runtime, afterBoth).cancel();

assertEquals(
	log,
	["waiting: cleanup"],
	"only the cleanup of the work it waited on should run",
);
```

So an `Async` that opened something closes it in two places: in the callback that
resolves, and in the cleanup. None of the effect's code runs when its fiber is
cancelled between two steps, so don't open something in one step and rely on a
later one to close it.

A fiber you start with `ctx.fork` isn't tied to yours: cancelling the parent
leaves it running. Fork it inside an `Async`, and cancel it in the cleanup, so
that no step separates the two:

```ts
import { assertEquals } from "@std/assert";
import { Async, Ready } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { Failed } from "@sekhmet/effect/effect-error";
import { Fiber, fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import * as miniResult from "@sekhmet/enum/result/mini";
import type { FiberError } from "@sekhmet/effect/fiber-error";

/** Runs `work` on a fiber of its own, and fails with however that one fails. */
function onItsOwnFiber<I, T, E>(
	work: Effect<I, T, E>,
): Effect<I, T, FiberError<E>> {
	return new Effect<I, T, FiberError<E>>((input, ctx) => {
		return Async((resolve) => {
			const child = Fiber.fromMini(ctx.fork(work, input));
			child.join((result) => {
				resolve(Ready(miniResult.mapErr(result, (error) => Failed(error))));
			});

			return () => child.cancel();
		});
	});
}

const log: string[] = [];
const waiting = new Effect<void, never, never>(() => {
	return Async(() => {
		return () => log.push("child released");
	});
});

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});
fork(runtime, onItsOwnFiber(waiting)).cancel();

assertEquals(
	log,
	["child released"],
	"cancelling the parent should cancel the child it waits on",
);
```

## Recursion

A function that calls itself directly grows the call stack, in an effect as
anywhere else. Put a `Deferred` or a `Chained` between the calls, and the fiber
makes them one at a time:

```ts
import { assert, assertEquals } from "@std/assert";
import { Chained, Deferred, Ready } from "@sekhmet/effect/continuation";
import { Effect, type EffectOutput } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import * as miniEnum from "@sekhmet/enum/core/mini";
import * as miniResult from "@sekhmet/enum/result/mini";

const DEPTH = 100_000;

/** Calls itself: the stack overflows. */
function direct(n: number): EffectOutput<number, never> {
	if (n === 0) return Ready(miniResult.Ok(0));
	return direct(n - 1);
}

/** A loop: each step replaces the one before it. */
function loop(n: number): EffectOutput<number, never> {
	if (n === 0) return Ready(miniResult.Ok(0));
	return Deferred(() => loop(n - 1));
}

/** Adds after the call, so every level waits for the one under it. */
function sum(n: number): EffectOutput<number, never> {
	if (n === 0) return Ready(miniResult.Ok(0));
	return Chained({
		firstStep: () => sum(n - 1),
		nextStep: (result) => {
			return Ready(miniResult.map(result, (total) => total + n));
		},
	});
}

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});
function run(work: (n: number) => EffectOutput<number, never>): string {
	const endings: string[] = [];
	const effect = new Effect<void, number, never>(() => work(DEPTH));
	fork(runtime, effect).join((result) => {
		const ending = miniEnum.match(result)({
			Ok: (value) => `ok: ${value}`,
			Err: (error) => {
				return miniEnum.match(error)({
					Failed: () => "failed",
					Cancelled: () => "cancelled",
					Panicked: (exception) => `panicked: ${String(exception)}`,
				});
			},
		});
		endings.push(ending);
	});
	return endings.join();
}

assert(
	run(direct).startsWith("panicked: RangeError"),
	"calling itself should overflow the stack",
);

assertEquals(run(loop), "ok: 0", "a Deferred loop should reach its end");

assertEquals(
	run(sum),
	"ok: 5000050000",
	"a Chained recursion should reach its end and come back",
);
```

They differ in what they keep. A `Deferred` loop keeps nothing. Recursion in a
`firstStep` keeps a waiting `nextStep` per level, so its memory grows with the
depth. Recursion in a `nextStep`, such as a `Chained` that does some work and then
goes round again, is a loop: the step before has finished, and it keeps nothing.
`andThen(() => again())` is one too.

A loop doesn't stop for other fibers at each step, but at each
[step budget](./glossary.md#step-budget).

## Input and ctx

The runtime's input reaches only the effect you fork. An operator receives it,
along with the `ctx`, and decides what the effects inside it get. Pass both on:
`getStructParams(work)(input, ctx)`. Leaving one out is a type error.

Pass another input to change what the inner effect reads. `provide` and `mapInput`
do this. By hand, `provide` is:

```ts
import { assertEquals } from "@std/assert";
import { Ready } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import * as miniResult from "@sekhmet/enum/result/mini";
import { getStructParams } from "@sekhmet/primordials/struct";
import { Ok } from "@sekhmet/enum/result";

function provide<I, T, E>({
	work,
	input,
}: {
	work: Effect<I, T, E>;
	input: I;
}): Effect<unknown, T, E> {
	return new Effect<unknown, T, E>((_input, ctx) => {
		return getStructParams(work)(input, ctx);
	});
}

const greet = new Effect<{ name: string }, string, never>(({ name }) => {
	return Ready(miniResult.Ok(`hello, ${name}`));
});

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});

const results: unknown[] = [];
const greetAda = provide({ work: greet, input: { name: "Ada" } });
fork(runtime, greetAda).join((result) => results.push(result));

assertEquals(
	results,
	[Ok("hello, Ada")],
	"the effect should read the input it was provided",
);
```

It returns the inner continuation as it is: it has no use for the result, so it
doesn't need a `Chained`. The built-in one wraps it in a `Deferred`, which costs a
step: thousands of these, each directly inside the next, then don't overflow the
stack. The other thing `ctx` does is
`ctx.fork(effect, input)`, which starts a [child fiber](#cancellation-and-cleanup).

## Build an operator, step by step

We want `thenAlways({ work, last })`: run `work`, then run the effect `last`
whichever way `work` ended, and end as `work` did. For example, log a request
whether it succeeded, failed or threw.

**1. Check that it doesn't exist.** `andThen` runs an effect on success, and
`orElse` on a typed failure. Nothing runs one after an exception, so this needs
to be written.

**2. Write the type.** `work` and `last` share an input and an error. Nobody reads
what `last` succeeds with, so that is `unknown`:

```ts ignore
function thenAlways<I, T, E>({
	work,
	last,
}: {
	work: Effect<I, T, E>;
	last: Effect<I, unknown, E>;
}): Effect<I, T, E>;
```

**3. Run the work, changing nothing.** Pass `input` and `ctx` on:

```ts ignore
return new Effect<I, T, E>((input, ctx) => {
	return getStructParams(work)(input, ctx);
});
```

**4. Ask: must I see the result?** Yes: `last` runs after `work` has ended, and we
give `work`'s result back. So it is a `Chained`, not a `Deferred`:

```ts ignore
return Chained({
	firstStep: () => getStructParams(work)(input, ctx),
	nextStep: (result) => Ready(result),
});
```

**5. Do the new thing in `nextStep`.** We must see `last`'s result too, so that
is another `Chained`. Returning `last`'s continuation on its own would answer
with `last`'s value.

**6. Decide every outcome.** When `last` succeeds, the answer is the first
`result`. When it fails or throws, we choose to let that win.

```ts
import { assertEquals } from "@std/assert";
import { Async, Chained, Ready } from "@sekhmet/effect/continuation";
import { Effect, Failure, Success } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import * as miniEnum from "@sekhmet/enum/core/mini";
import * as miniResult from "@sekhmet/enum/result/mini";
import { getStructParams } from "@sekhmet/primordials/struct";
import { Failed, Panicked } from "@sekhmet/effect/fiber-error";
import { Err, Ok } from "@sekhmet/enum/result";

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

// 7. Try every ending: value, typed failure, exception, last failing, cancel
const boom = new Error("boom");
function throws(): never {
	throw boom;
}

const log: string[] = [];
const last = new Effect<void, void, string>(() => {
	log.push("last");
	return Ready(miniResult.Ok(undefined));
});

const runtime = new Runtime<void>({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});

const results: unknown[] = [];
const effects: Effect<void, number, string>[] = [
	thenAlways({ work: Success(1), last }),
	thenAlways({ work: Failure("offline"), last }),
	thenAlways({ work: Success(1).map(throws), last }),
	thenAlways({ work: Success(1), last: Failure("log full") }),
];
for (const effect of effects) {
	fork(runtime, effect).join((result) => results.push(result));
}

assertEquals(
	results,
	[Ok(1), Err(Failed("offline")), Err(Panicked(boom)), Err(Failed("log full"))],
	"each should end as its work did, unless last fails",
);

assertEquals(
	log,
	["last", "last", "last"],
	"last should run after a value, a failure and an exception",
);

const waiting = new Effect<void, number, string>(() => Async(() => {}));
fork(runtime, thenAlways({ work: waiting, last })).cancel();

assertEquals(log.length, 3, "last should not run when the fiber is cancelled");
```

**7. Try every ending**, as the end of that block does. The last one is the
surprise: a cancel skips `last`, since a cancelled fiber runs no more steps. So
`thenAlways` is right for a log line and wrong for closing a file. What must
happen on a cancel belongs in an `Async`'s [cleanup](#cancellation-and-cleanup).
[Testing effects](./testing.md#a-custom-operator) turns this step into a test
file.

## Which operator already does this?

| You want to                                    | Use                                                                               |
| ---------------------------------------------- | --------------------------------------------------------------------------------- |
| start from a value or an error                 | `Success`, `Failure`                                                              |
| change the value, or the error                 | `map`, `mapError`                                                                 |
| do more work with the value                    | `andThen`                                                                         |
| make the value the next effect's input         | `and`                                                                             |
| do other work after a typed failure            | `orElse`, or `or` to make the error the input                                     |
| turn a typed failure into a value              | `mapOr`, `mapOrElse`                                                              |
| look at how it ended, and change nothing       | `inspect`, `inspectError`, `inspectException`                                     |
| look at it with an effect, such as a log write | `inspectEffect`, `inspectErrorEffect`                                             |
| run the effect that is the value               | `flatten`                                                                         |
| give an effect its input, or change it         | `provide`, `mapInput`                                                             |
| run two at once                                | `zip`                                                                             |
| wait for a fiber from an effect                | `fiber.joinEffect()`                                                              |
| repeat or retry                                | `andThen` or `orElse`, in a function that returns the effect                      |
| wait for a promise, a timer or an event        | nothing built in: write an [`Async`](#async-something-outside-will-call-you-back) |
| handle an exception                            | nothing built in: write a [`Chained`](#chained-you-must-see-a-result-first)       |

The [concepts](./concepts.md#continuations) page says how a fiber runs a chain,
and the [recipes](./recipes.md) have more effects built with `Async`.
[Testing effects](./testing.md) is for checking the ones you write. When one does
the wrong thing, look up what you see in [common mistakes](./common-mistakes.md).
