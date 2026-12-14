---
kind: reference
---

# Glossary

The terms of `@sekhmet/effect`'s ubiquitous language, each named the way the
code names it. Terms Sekhmet's packages share live once in the
[root glossary](../../../docs/glossary.md); this page links there instead of
redefining them.

## Describing work

### Effect

`Effect<I, T, E>`: a description of a computation that takes an **input** `I`
and either succeeds with a value `T` or fails with a typed error `E`. Building
one runs nothing; it runs only once it is forked on a [runtime](#runtime).

### Effect function

`EffectFn<I, T, E>`: the function an `Effect` wraps,
`(input, ctx) => EffectOutput`. It receives the effect's input and the
[execution context](#execution-context), and returns the first
[continuation](#continuation) of the computation.

### Input

The value an effect receives when it runs. It comes from the
[runtime](#runtime), or from `ctx.fork` for a child fiber, so an effect can
read configuration or dependencies without closures. `ask` reads it, `provide`
gives an effect its input instead, and `mapInput` makes it from another.

### Success and Failure

`Success(value)` and `Failure(error)` build effects that finish at once:
`Ready(Ok(value))` and `Ready(Err(Failed(error)))`. They read nothing of their
input (`I` is `unknown` unless annotated), so they fit under any.

### Effect result

`EffectResult<T, E>`: what an effect settles with, a
[Result](../../../docs/glossary.md#result) of the value or an
[effect error](#effect-error). `EffectOutput<T, E>` is a continuation of one.

### Effect error

`EffectError<E>` (`@sekhmet/effect/effect-error`): how an effect fails, in
one of two variants. `Failed(error)` carries the typed error `E`;
`ExceptionOccurred(exception)` carries something a callback threw. Like every
enum here, it has a constructor per variant, `is…` predicates, accessors
(`failed`, `exceptionOccurred`) and the `expect…`/`unwrap…` set.

### Typed failure

A failure the effect's type names, `Failed(error)`, from `Failure` or
`mapError`. The error-handling combinators (`mapError`, `mapOr`, `mapOrElse`,
`or`, `orElse`, `inspectError`) see only these; model expected failures this
way.

### Exception

An `ExceptionOccurred(exception)`: a callback threw. Every combinator catches
it and turns it into this variant, the typed handlers skip it, and only
`inspectException` sees it. A thrown exception is a bug to fix, so a fiber
reports it as [Panicked](#fiber-error).

### Combinator

A function that derives a new effect from others: `map`, `mapError`, `mapOr`,
`mapOrElse`, `andThen`, `and`, `orElse`, `or`, `inspect`, `inspectError`,
`inspectException`, `provide`, `mapInput`, `zip` and `zipWith`. `andThen` and
`orElse` run the next effect with the **same input**; `and` and `or` pass the
value or error **as its input**. These four infer their types from both steps,
and reject errors or values of two unrelated types.

## Continuations

### Continuation

`Continuation<T>` (`@sekhmet/effect/continuation`): one step of a
computation, what an effect function returns. It is [Ready](#ready),
[Async](#async), [Deferred](#deferred) or [Chained](#chained), tested with
`isReady`, `isAsync`, `isDeferred` and `isChained`.

### Ready

`Ready(result)`: the computation is done, with its
[effect result](#effect-result).

### Async

`Async((resolve) => cleanup)`: the computation waits on outside work. The work
calls its [resolver](#resolver) with the next continuation, and may return a
[cleanup](#cleanup).

### Deferred

`Deferred(() => next)`: one more synchronous step.

### Chained

`Chained({ firstStep, nextStep })`: two steps to run in order, its
`ChainedSteps`. The first runs, and the next continues with its result, or with
the [exception](#exception) it threw. [Combinators](#combinator) build one, so a
long chain runs step by step instead of growing the call stack. The variant
holds a `ChainedContinuation`, a function that opens the steps without running
them, since a reader can't know the types of a first step it didn't build.

### Resolver

The `resolve` callback an `Async` step receives. It is one-shot: only its
first call counts, and a late call after cancellation is ignored.

### Cleanup

`CancellationFn`: the function an `Async` step may return. A
[canceled](#cancel) fiber that is suspended on that step calls it; a throwing
cleanup is logged, not rethrown (**known bug**
[#212](https://github.com/ben-laird/sekhmet/issues/212): it should be reported once,
through the runtime's panic boundary).

## Fibers

### Fiber

`Fiber<I, T, E>`: one running effect. It moves through the
[fiber states](#fiber-state) and completes once, with a
[fiber result](#fiber-result).

### Fork

`fork(runtime, effect)`: creates a fiber for the effect and queues its first
step on the runtime's [scheduler](#scheduler). `@sekhmet/effect/fiber`,
`…/execution` and the root share one `fork`, which hands out a main fiber;
`@sekhmet/effect/fiber/mini` has the mini one. Inside an effect,
`ctx.fork(effect, input)` starts a child fiber with the same runtime
configuration. `ctx.fork` hands out a mini fiber, which `Fiber.fromMini` views
as a main one.

### Fiber state

`FiberState` (`@sekhmet/effect/fiber-state`): `Queued` (created, not
started), `Running` (stepping through continuations), `Suspended` (waiting on
an `Async` step) or `Complete` (finished with its result). A fiber's state
changes in place as it runs, so a predicate's narrowing holds only until the
next step. Main's `complete`, `isCompleteAnd`, `expectComplete` and the
`unwrapComplete` set hand out the [fiber result](#fiber-result) as main values.
A `match` on a main fiber state hands its `Complete` arm the mini result the
state holds, and the records of the other three hold a mini effect,
continuation and finalizers.

### Fiber result

`FiberResult<T, E>`: what a fiber completes with, a
[Result](../../../docs/glossary.md#result) of the value or a
[fiber error](#fiber-error). Main hands it out as a main `Result` of a main
`FiberError`, and mini as mini ones; the value and the typed error inside are
the effect's own. The alias names the mini classes, for a parameter: a main
result fits one, and is itself a `Result<T, FiberError<E>>`.

### Fiber error

`FiberError<E>` (`@sekhmet/effect/fiber-error`): how a fiber fails.
`Failed(error)` is the effect's typed failure, `Panicked(exception)` is an
effect's [exception](#exception), and `Canceled()` marks a
[canceled](#cancel) fiber.

### Join

`join(fiber, finalizer)` (`fiber.join` in main): registers a
[finalizer](#finalizer) for the fiber's result, which main hands it as main
values.

### Finalizer

`Finalizer<T, E>`: a callback that receives a fiber's result when it
completes, or at once if it already has. Every finalizer runs exactly once, in
registration order; one that throws is logged with `console.error` and the
others still run (**known bug** [#212](https://github.com/ben-laird/sekhmet/issues/212):
it should be reported once, through the runtime's panic boundary). On a fiber that
has already completed, the throw goes to `join`'s caller (**known bug**
[#257](https://github.com/ben-laird/sekhmet/issues/257)). The alias names
the mini classes, in main too: one fits main's `join`, whose callbacks receive a
main [fiber result](#fiber-result).

### Cancel

`cancel(fiber)` (`fiber.cancel()` in main): completes a pending fiber with
`Err(Canceled())` at once, calls the [cleanup](#cleanup) of the `Async` step
it is suspended on, then runs its finalizers. Canceling a complete fiber does
nothing.

### Join effect

`fiber.joinEffect()` in main, or `joinEffect(fiber)` from
`@sekhmet/effect/concurrency` or mini: an effect that waits for a
fiber and succeeds with its value. It reads nothing of its input (`unknown`
unless annotated), so it fits under any. Its typed error is the fiber's whole
[fiber error](#fiber-error), a main one in main.

### Zip

`left.zip(right)` in main, or `zip(left, right)` from
`@sekhmet/effect/concurrency` or mini: runs both effects concurrently on child fibers with the
same input, and succeeds with `[left, right]` in argument order. If either side
fails, it cancels the other; canceling the zip cancels both sides.

`left.zipWith({ other: right, combine })` in main, or
`zipWith(left, { other: right, combine })` from `@sekhmet/effect/concurrency`
or mini, is a zip whose pair `combine([leftValue, rightValue])` turns into one
value: `zip`, then `map` with `combine`, so it ends, cancels and takes its
steps as those two do.

## Running

### Runtime

`Runtime<I>`: where effects run. It holds the [input](#input) every effect
forked on it receives, and its configuration: the [scheduler](#scheduler) and
an optional fiber [step budget](#step-budget).

### Execution context

`ExecutionContext`: the `ctx` an effect function receives. It shares its
runtime's configuration, and its `fork` starts a child fiber with a given
input.

### Step budget

How much work runs before yielding. A fiber takes at most
`fiberConfig.stepBudget` steps per turn (default 1024), then reschedules
itself, so one long effect cannot starve the others; a scheduler runs at most
its `stepBudget` tasks per turn (default 128). Either
is a positive integer, or `Infinity` for no limit. Any other number is a bug,
so `new Scheduler` or `new Runtime`
[panics](../../../docs/glossary.md#panic) on it, with
`Panic (effect/InvalidStepBudget)`.

## Scheduling

### Scheduler

`Scheduler`: runs queued tasks in FIFO order, in [turns](#turn): `run(task)`
queues new work, and [`resume(task)`](#scheduler-resume) work going on. Between turns
it calls its [schedule function](#schedule-function) to decide when the next
turn runs. Its `state` is a `SchedulerState`
(`@sekhmet/effect/scheduler-state`): `Idle`, `Scheduled` (a turn is pending)
or `Running`. It changes in place as the scheduler runs. A task that throws
doesn't stop it: the rest of the turn runs, and the throw leaves the scheduler
once it is `Idle` or its next turn is scheduled, several as one
`Panic (effect/TasksThrew)`, whose [issue](#issue-code) holds them in
the order the tasks ran.

### Turn

One drain of the scheduler's queue: the tasks queued when it starts, up to the
scheduler's step budget. A task queued during a turn runs in a later one.

### Schedule function

`ScheduleFn`: `(runStep, context) => void`, called once per turn to run
`runStep` now or later. Its `ScheduleContext` gives the `queueDepth`, the
`turnIndex`, the `stepsLastTurn` and the [turn reason](#turn-reason). It is
called without a receiver, as a host function like `queueMicrotask` requires.

### Turn reason

`TurnReason`, the `reason` of a `ScheduleContext`: why the scheduler dispatches
a turn. `"Started"`: [`run`](#scheduler) queued new work on an `Idle`
scheduler, such as a fiber `fork` starts. `"Resumed"`:
[`resume`](#scheduler-resume) queued work going on on an `Idle` scheduler.
`"Continued"`: tasks were left when the last turn ended. A schedule that runs a
`"Started"` turn at once runs the new work inside the call that started it.

### Scheduler resume

`Scheduler.resume(task)`: queues a task that goes on with work the scheduler
ran before, as `run` does, except that the turn it dispatches from `Idle` has
the [reason](#turn-reason) `"Resumed"`. A fiber resumes through it once its
`Async` step resolves, so a schedule can let it carry on where it makes new
work wait. Called during a turn, as when a fiber's step budget runs out, it
only queues the task, and the next turn is `"Continued"`.

### Built-in schedules

The schedules the package provides. `sync` (now, in the same call stack,
stack-safe) and `microtask` take no options, so each is a `ScheduleFn` itself,
passed uncalled (`schedule: sync`); the rest are factories that build one from
their options: `macrotask` (with an optional `delay`),
`adaptive` (a microtask when the queue is at least `busyThreshold` deep, else a
macrotask), `throttled` (a macrotask every `turnsPerTick` turns, else now,
except that a `"Started"` turn it would run now runs on a microtask, so `fork`
always returns before its effect runs) and
`batched` (a microtask after a turn of at least `fullTurnThreshold` steps, else
a macrotask; a `"Started"` turn, new work reaching it `Idle`, always a
microtask, whatever the burst before it ran).

## Panics

### Issue code

The code of the `@sekhmet/issue` issue an effect panic carries as its cause,
which also names the panic (`Panic (effect/…)`). The issue's message is a fixed
sentence with no runtime values; its value holds the facts:

- `effect/InvalidStepBudget`: a refused [step budget](#step-budget); the value
  is `{ owner, stepBudget }`, `owner` being `"scheduler"` or `"fiber"`.
- `effect/NotAContinuation`: a step handed its fiber anything but a
  [continuation](#continuation); the fiber ends `Panicked` with it, and the
  value is `{ returned }`.
- `effect/TasksThrew`: two or more tasks threw out of a
  [scheduler](#scheduler)'s turns; the value is `{ thrown }`, in the order the
  tasks ran. A single throw leaves unchanged.

A failed `expect…` or `unwrap…` of an effect enum raises enum's
`enum/UnexpectedVariant`, as every enum's unwrap does.

## Shared terms

These come from other packages and are defined in the
[root glossary](../../../docs/glossary.md):

- [main/mini](../../../docs/glossary.md#main-and-mini): `effect`, `fiber` and
  the five enums come in both forms; the rest of the package is flat.
- [Result](../../../docs/glossary.md#result): `Ok` and `Err`, which effect and
  fiber results are.
- [Enum](../../../docs/glossary.md#enum): `Continuation`, `EffectError`,
  `FiberError`, `FiberState` and `SchedulerState` are enums, each structured
  like `Option` and `Result`.
- [Struct](../../../docs/glossary.md#struct): `Effect`, `Fiber`, `Runtime` and
  `ExecutionContext` wrap their parameters in one.
- [Panic](../../../docs/glossary.md#panic): a fiber's `Panicked` marks a bug
  the same way, though this package does not use `@sekhmet/panic`'s runtime. A
  refused [step budget](#step-budget) throws one, as do several throwing tasks,
  each with an [issue code](#issue-code).
