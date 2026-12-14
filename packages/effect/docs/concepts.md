---
kind: explanation
---

# Concepts

How `@sekhmet/effect` runs work: effects and their continuations, the error
channel, fibers, the runtime and its scheduler, and cancellation.

## Effects

`Effect<I, T, E>` wraps a function `(input: I, ctx) => Continuation`. The three
type parameters are:

- `I`, the **input** the effect receives when it runs;
- `T`, the **success** value;
- `E`, the typed **error**.

Building an effect never runs it. You build them with `Success(value)`,
`Failure(error)`, `ask()` (which succeeds with its input), or `new Effect(fn)`,
and derive new ones with combinators:

| Combinator                                             | Runs when     | Does                                               |
| ------------------------------------------------------ | ------------- | -------------------------------------------------- |
| `map(f)`                                               | success       | transforms the value                               |
| `mapError(f)`                                          | typed failure | transforms the error                               |
| `mapOr(d, f)`                                          | either        | maps the value, or uses `d` on a typed failure     |
| `mapOrElse({Ok,Err})`                                  | either        | maps both arms to one success type                 |
| `andThen(f)`                                           | success       | runs the effect `f(value)` with the **same input** |
| `and(next)`                                            | success       | runs `next` with the **value as its input**        |
| `orElse(f)`                                            | typed failure | runs the effect `f(error)` with the same input     |
| `or(fallback)`                                         | typed failure | runs `fallback` with the **error as its input**    |
| `inspect(f)`, `inspectError(f)`, `inspectException(f)` | that arm      | calls `f` for a side effect, keeps the outcome     |
| `provide(x)`                                           | —             | runs the effect with the input `x`                 |
| `mapInput(f)`                                          | —             | runs the effect with the input `f(input)`          |
| `zip(other)`                                           | —             | runs both concurrently, succeeds with a tuple      |
| `zipWith({ other, combine })`                          | —             | `zip`, then combines the pair with `combine`       |

The four sequencing combinators (`andThen`, `and`, `orElse`, `or`) infer what
mini's functions do: the value or error the effect shares with the next step
comes from the two together. A step that can't fail may be followed by one that
can, two string-literal errors become a union, and of two error classes where
one fits the other, the wider wins. Two unrelated types are a type error: map
one error to the other with `mapError`, or name the wider type
(`andThen<User, Config, NotFound | Denied>(…)`). The input is what both steps
need: one that reads no input may be followed by one that does, and one that
reads a `Config` by one that reads a config that says more. Two unrelated inputs
are a type error. A union of effects whose callback would be handed different
values (`Effect<I, string, E> | Effect<I, number, E>` with `andThen`) is one
too, as in mini: annotate it with one type, `Effect<I, string | number, E>`. A
union of effects that read different inputs takes `and` and `or` once annotated
with an input both accept, `Effect<Config & Database, T, E>`.

One wrong step can compile, a TypeScript bug
([microsoft/TypeScript#65752](https://github.com/microsoft/TypeScript/issues/65752),
sekhmet [#285](https://github.com/ben-laird/sekhmet/issues/285)), in main and
mini alike. In code generic over an effect's types whose value is a union with a
type parameter in it (`e: Effect<I, T | null, E>`), a fallback of another type
parameter compiles after one that fits: in one chain (`e.or(next).or(other)`) or
in two calls off `e`. Annotating each step, or the function's result, with
`Effect<I, T | null, E>` doesn't catch it, and the result is typed as holding a
`T` while it holds the other. Check such fallbacks by hand. The opposite order,
`e.or(other)` then `e.or(next)`, crashes TypeScript 5.8 to 6.0 ("Debug Failure.
No error for last overload signature"), where 7.0 reports the error.

The input comes from the runtime (see below), so an effect can read
configuration or dependencies without closures:

```ts
import { assertEquals } from "@std/assert";
import { Ready } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import * as mini from "@sekhmet/enum/result/mini";
import { Ok } from "@sekhmet/enum/result";

type Config = { greeting: string };

const greet = new Effect<Config, string, never>((config) =>
	Ready(mini.Ok(`${config.greeting}, world`)),
);

const runtime = new Runtime({
	input: { greeting: "Hello" },
	config: { scheduler: new Scheduler({ schedule: sync }) },
});

const results: unknown[] = [];
fork(runtime, greet).join((result) => results.push(result));

assertEquals(
	results,
	[Ok("Hello, world")],
	"the effect should greet with the runtime's input",
);
```

## Continuations

An effect's function returns a `Continuation`, one step of the computation:

- `Ready(result)`: done; `result` is `Ok(value)` or `Err(EffectError)`.
- `Async((resolve) => cleanup)`: waiting on outside work. Call `resolve` with
  the next continuation when it finishes. The optional returned function is the
  cleanup a canceled fiber calls.
- `Deferred(() => next)`: one more synchronous step.
- `Chained({ firstStep, nextStep })`: run `firstStep`, then continue with
  `nextStep(result)`. Every combinator but `zip`,
  `provide` and `mapInput` builds one.

Only the first call to `resolve` counts; later calls are ignored.

[Choose a continuation](./continuations.md) says which to return when, and how to
write an operator of your own. [Common mistakes](./common-mistakes.md) says what
went wrong when an effect doesn't do what you meant.

### How a chain runs

When a function calls another, the call stack keeps a **return address**: where
to go on once the inner call is done. `Chained` is the same note, kept as a
value instead of on the call stack: do `firstStep`, and when it has a result, go
on at `nextStep`. The return addresses of a deep chain are plain objects on the
heap, so a chain of a hundred thousand `map`s can't overflow the stack.

`work.map(f).map(g)` nests to the left: the innermost step is the one to run
first, under everything that waits for it. When the fiber finds a chain inside
the first step of another, it regroups the two, so the work is on top and the
steps waiting for it are behind it:

```txt
run (run (work) then f) then g
  → run work, then (f, then g)
```

Once regrouped, a step of the work costs the same few calls however many
combinators surround it.

A combinator costs a fiber two steps, whether it applies to the result or passes
it on: one runs its first step, and one its next step. `provide` and
`mapInput` wait for nothing, and cost one. (An outermost next step
that throws saves the step that would have completed the fiber.) So `map` over a
`Success` takes four: one starts the effect, one runs the first step, one the
`map`, and one completes the fiber.

## Errors

An effect fails in one of two ways, the two variants of `EffectError`:

- `Failed(error)`: the typed error `E`, from `Failure` or `mapError`. The
  error-handling combinators (`mapError`, `mapOr`, `mapOrElse`, `or`, `orElse`,
  `inspectError`) see only these.
- `ExceptionOccurred(exception)`: something threw. Every combinator catches
  exceptions from the callbacks you pass it and turns them into this variant.
  The typed handlers skip it; only `inspectException` sees it.

When a fiber completes, these become its `FiberError`: `Failed(error)` stays
`Failed`, and `ExceptionOccurred` becomes `Panicked(exception)`. A third
variant, `Canceled`, marks a canceled fiber. A thrown exception is a bug to
fix, not a failure to handle; model expected failures with `Failure`.

## Fibers

A **fiber** is one running effect. `fork(runtime, effect)` creates it and queues
its first step on the runtime's scheduler. Its state moves through:

1. `Queued`: created, not started.
2. `Running`: stepping through continuations.
3. `Suspended`: waiting on an `Async` continuation.
4. `Complete`: finished with a `FiberResult` (`Ok`, or `Err(FiberError)`).

A fiber runs at most 1024 steps per turn (`fiberConfig.stepBudget` on the
runtime) and then reschedules itself, so one long effect cannot starve other
fibers.

`fiber.join(finalizer)` registers a **finalizer**: a callback that receives the
result when the fiber completes, or at once if it already has. Every finalizer
runs exactly once. A finalizer that throws is logged with `console.error` and
the others still run.

**Known bug:** [#212](https://github.com/ben-laird/sekhmet/issues/212): a finalizer's
or a cleanup's throw, and an exception that ends a fiber `Panicked`, should each
be reported once through the runtime's panic boundary, with nothing on
`console.error`. Today nothing reports the last.

**Known bug:** [#257](https://github.com/ben-laird/sekhmet/issues/257): on a fiber that
has already completed, a finalizer's throw isn't logged, and goes to `join`'s
caller.

`fiber.joinEffect()` turns a fiber into an effect that waits for it, so you can
compose a running fiber with other effects. It reads nothing of its input, so it
fits in a chain under any, whatever input the fiber itself was given. Its error
is the fiber's whole `FiberError`.

Both hand out main values: the result is a main `Result`, and its error a main
`FiberError`, so `result.isErrAnd((error) => error.isCanceled())` chains. Your
own value and error, inside them, are left as they are. `joinEffect(fiber)` from
`@sekhmet/effect/concurrency` is the same as the method. Mini's `join` and
`joinEffect` hand out mini ones for the same fiber, and take the same steps.

Inside an effect, `ctx.fork(effect, input)` (on the `ExecutionContext` passed as
the second argument) starts a child fiber with the same runtime configuration.
It hands out a mini fiber: `Fiber.fromMini(ctx.fork(effect, input))` has main's
methods.
`zip` is built this way. Canceling a fiber doesn't cancel the children it
forked: an effect that forks one
[cancels it in its cleanup](./continuations.md#cancellation-and-cleanup).

## The runtime and its scheduler

`new Runtime({ input, config })` holds:

- `input`: what every effect forked on it receives;
- `config.scheduler`: the `Scheduler` that runs fiber steps;
- `config.fiberConfig.stepBudget` (optional): steps per fiber turn, default
  1024.

A `Scheduler` runs queued tasks in FIFO order, up to `stepBudget` tasks per turn
(default 128). Both budgets are a positive integer, or `Infinity` for no limit;
`new Scheduler` and `new Runtime` panic on any other number
(`Panic (effect/InvalidStepBudget)`), since a budget of 0
or `NaN` would loop forever without doing any work. Between turns it calls its **schedule function** to decide when
the next turn runs. A raw task given to `scheduler.run` that throws doesn't stop
the others: once the turns that ran without a yield are over, the scheduler is
`Idle` or has its next turn scheduled, and the throw leaves it, unchanged if it
is the only one, else with the others in one
`Panic (effect/TasksThrew)`, whose issue holds every throw in the order
the tasks ran. It leaves
through the call that dispatched the turn when the schedule runs that turn at
once: `run` on `sync`, and on `throttled()` also `resume` for a `"Resumed"`
turn between yields, called from a fiber's `Async` resolver. When the schedule
runs the turn later, it leaves through the event loop. A
fiber catches what its effect throws, and ends `Panicked` when a step hands it
anything but a continuation (with `Panic (effect/NotAContinuation)`), so
neither leaves the turn. Each of these panics carries an
[issue](#issue-codes) as its cause. The built-in schedules:

| Schedule      | Next turn runs                                                                                                                                        |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sync`        | immediately, in the same call stack (stack-safe)                                                                                                      |
| `microtask`   | in a microtask (`queueMicrotask`)                                                                                                                     |
| `macrotask()` | in a macrotask (`setTimeout`, optional `delay`)                                                                                                       |
| `adaptive()`  | microtask when the queue is deep (`busyThreshold`, default 16), else macrotask                                                                        |
| `throttled()` | synchronously, except every `turnsPerTick` turns (default 4) it yields a macrotask; a `"Started"` turn it would run synchronously runs on a microtask |
| `batched()`   | microtask after a full turn (`fullTurnThreshold`, default 64), else macrotask; a `"Started"` turn always a microtask                                  |

`sync` and `microtask` take no options, so each is a schedule itself: pass it
uncalled (`schedule: microtask`). The others are factories that build one from
their options (`schedule: macrotask({ delay })`).

`sync` suits tests and scripts: a fork runs to completion (or to its first
`Async`) before `fork` returns. Every other built-in schedule returns from
`fork` before the effect runs. In an app, a yielding schedule keeps the event
loop responsive.

You can also pass your own function; it receives the step to run and a context
with `queueDepth`, `turnIndex`, `stepsLastTurn` and `reason`, why the turn is
dispatched:

| `reason`      | The turn is dispatched because                                                                           |
| ------------- | -------------------------------------------------------------------------------------------------------- |
| `"Started"`   | `scheduler.run` queued a task on an `Idle` scheduler: new work, such as `fork` starts                    |
| `"Resumed"`   | `scheduler.resume` queued a task on an `Idle` scheduler: a fiber going on once its `Async` step resolves |
| `"Continued"` | tasks were left in the queue when the last turn ended                                                    |

A schedule that runs a `"Started"` turn at once runs the new work inside the
call that started it, so `fork` returns after its effect has run, as on
`sync`. `throttled` runs that turn on a microtask instead, and lets a
`"Resumed"` one carry on at once; `batched` runs every `"Started"` turn on a
microtask, so a burst of new work starts the same way whatever ran before, and
backs a `"Resumed"` turn off to a macrotask after a light turn, so a fiber
awaiting in a loop lets timers run.
[Start every burst with a macrotask](./recipes.md#start-every-burst-with-a-macrotask)
wraps `throttled` in a schedule of your own, and
[Testing effects](./testing.md#crank-a-fiber-by-hand) uses one to run turns by
hand.

### Issue codes

Every panic effect raises carries an `@sekhmet/issue` issue as its cause, and
is named after the issue's code. The issue's message is a fixed sentence; the
panic's message adds what was found. Read the cause with `readIssue` and check
its `code()`.

| Code                       | Raised when                                                       | Value                   |
| -------------------------- | ----------------------------------------------------------------- | ----------------------- |
| `effect/InvalidStepBudget` | `new Scheduler` or `new Runtime` is given a refused step budget   | `{ owner, stepBudget }` |
| `effect/NotAContinuation`  | a step hands a fiber anything but a continuation (its `Panicked`) | `{ returned }`          |
| `effect/TasksThrew`        | two or more raw tasks threw in the turns that ran without a yield | `{ thrown }`, in order  |
| `enum/UnexpectedVariant`   | an `expect…` or `unwrap…` of an effect enum finds another variant | enum's facts            |

## Cancellation and cleanup

`fiber.cancel()` completes the fiber with `Err(Canceled())` at once, then:

1. if the fiber was suspended, it calls the cleanup that its pending `Async`
   returned (a throwing cleanup is logged, not rethrown, which is
   also [#212](https://github.com/ben-laird/sekhmet/issues/212));
2. it runs the fiber's finalizers with the canceled result.

Canceling a completed fiber does nothing, and a late `resolve` from the
canceled async work is ignored.

```ts
import { assertEquals } from "@std/assert";
import { Async } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Canceled } from "@sekhmet/effect/fiber-error";
import { Err } from "@sekhmet/enum/result";

const log: string[] = [];
const wait = new Effect<void, never, never>(() =>
	Async(() => () => log.push("cleanup")),
);

const runtime = new Runtime({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync }) },
});

const results: unknown[] = [];
const fiber = fork(runtime, wait);
fiber.join((result) => {
	log.push("finalizer");
	results.push(result);
});

fiber.cancel();

assertEquals(
	results,
	[Err(Canceled())],
	"a canceled fiber's finalizer should see Canceled",
);

assertEquals(
	log,
	["cleanup", "finalizer"],
	"cancel should run the pending cleanup before the finalizers",
);
```

`zip` uses cancellation for you: if either side fails, it cancels the other, and
canceling the zipped fiber cancels both sides.
