# Changelog

All notable changes to this Package are documented in this file. The
format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this Package adheres to [Semantic Versioning](https://semver.org/).

## [0.10.0] - 2026-12-14

### Changed

- **BREAKING** sync and microtask from @sekhmet/effect/scheduler are schedules, not factories: each is a frozen ScheduleFn constant. They took no options and held no state, and passing one uncalled (schedule: microtask) type-checked but never stepped a fiber. Now the uncalled form is the correct one and calling either is a type error. No alias: replace sync() with sync and microtask() with microtask. macrotask, adaptive, throttled and batched, which take options, stay factories. (#364)
- **BREAKING** Spell Cancelled with one l, in American English (Sekhmet now writes American English throughout). FiberError's Cancelled variant is Canceled: the constructor Canceled(), its kind "Canceled", and the predicate isCanceled (function and method). The error a canceled zip reports reads "Fiber was canceled". No aliases: rename Cancelled to Canceled and isCancelled to isCanceled. Cancellation and CancellationFn keep their names, which are American English already. (#351)

## [0.9.0] - 2026-12-04

### Changed

- **BREAKING** Every panic the package raises now carries an @sekhmet/issue issue as its cause and is named after the issue's code. A refused step budget throws Panic (effect/InvalidStepBudget), where it was Panic (InvalidStepBudget) with the budget as its cause; the issue's value is { owner, stepBudget }. A step that returns no continuation ends its fiber Panicked with Panic (effect/NotAContinuation), where it was Panic (NotAContinuation) with the value as its cause; the issue's value is { returned }. The panic messages keep their text, with every runtime value described by @sekhmet/panic's describeThrown, which never throws: what a step returned keeps its hints for a Promise and a bare struct, and is otherwise described as describeThrown gives it (got 42 where it was got a number, got [object Object] where it was got an object). A step that returns a Proxy whose traps throw now ends its fiber Panicked instead of throwing out of the turn and leaving the fiber Running. Several raw tasks that throw out of a scheduler's turns now leave as one Panic (effect/TasksThrew), whose issue holds every throw in the order the tasks ran as { thrown }, instead of a plain AggregateError; a single throw still leaves unchanged. Every failed expect… and unwrap… of Continuation, EffectError, FiberError and FiberState throws Panic (enum/UnexpectedVariant), with enum's issue holding the expected kind, the value and its payload, where the cause used to be the value itself. Read a cause with readIssue and check its code. The package now depends on @sekhmet/issue (#164).

## [0.8.0] - 2026-12-04

### Added

- Add ask, mapInput and provide to @sekhmet/effect's effect feature, as mini functions and in main: ask() is an effect that succeeds with its own input, to start an effect that reads its dependencies; effect.mapInput(adapt) runs an effect with the input adapt makes from the one it is given; and effect.provide(input) gives an effect its whole input, so that it reads nothing from the runtime. ask costs what a Success does, and mapInput and provide one step each (#289).
- zipWith runs two effects concurrently, as zip does, and combines their values with a function: zipWith(self, { other, combine }) from mini and from @sekhmet/effect/concurrency (and the root), and effect.zipWith({ other, combine }) on main Effect. combine is given the pair zip yields, combine: ([left, right]) => …, so zipWith is zip, then map with the same callback: it fails, panics, cancels and takes the steps of the two written out, and a throw in combine is an exception, as in any operator. ZipWithParams names its argument (#289)

### Changed

- **BREAKING** A schedule now learns why each turn starts: ScheduleContext.reason is a TurnReason, "Started" (Scheduler.run reached an idle scheduler), "Resumed" (the new Scheduler.resume did) or "Continued" (tasks left after a turn), and a fiber goes on through resume once an Async step resolves. throttled runs a Started turn on a microtask where its count would have run it at once, so fork always returns before its effect runs, however much ran on the scheduler before (#222). batched starts every burst of new work (a Started turn) on a microtask, whatever the last burst ran, while a fiber resuming after a light turn still backs off to a macrotask (#296). Breaking: a hand-built ScheduleContext now needs a reason.
- **BREAKING** Main Effect's and, andThen, or and orElse infer what their mini functions do (#237): each is mini's signature with self as a typed this, so values and errors join as in mini (two string-literal errors make a union, the wider of two error classes wins), and the input is still what both steps need. A union of effects whose callback would be handed different values or errors, such as (Effect<I, string, E> | Effect<I, number, E>).andThen(...), no longer compiles, as in mini: annotate it with one type (Effect<I, string | number, E>). Calls that were rejected for widening now compile and widen: annotate the result where the narrower type matters. Explicit type arguments keep their positions; signatures no longer name Decided.
- **BREAKING** joinEffect (the Fiber method, concurrency's function and mini's) reads nothing of its input and is now typed so: generic in its input, unknown by default, where it was void, so a joined fiber fits in a chain that reads a Config. JoinedEffect takes the input as a third type argument. An effect inferred from it no longer takes an Effect<void, …> where its own type decides the input: on the right of its zip, in andThen<U>(…) or orElse<F>(…) with the input left out, or assigned later to a let, array or Map inferred from it; nor is an Effect<void, …> a JoinedEffect<T, E>. Name the input: joinEffect<void>() or JoinedEffect<T, E, void> (#258)

### Fixed

- A raw task that throws no longer stops its Scheduler: the rest of its turn runs, the scheduler ends Idle or Scheduled, and later fibers run. The throw still leaves the scheduler, once the turns that ran without a yield are over: on sync() later tasks run before it reaches run's caller, and several throws leave together as one AggregateError. An effect step that returns anything but a continuation (from untyped code: undefined, a Promise from an async function, a number, a plain object, a bare Result) ends its fiber Panicked with a NotAContinuation panic that names what it got, instead of throwing out of the turn and stopping the scheduler or leaving the fiber Running. An Async resolved with undefined during its setup no longer leaves its fiber Suspended for good (#301). A turn that continues after a yield reads Running. Nothing that worked before changes (#215).

## [0.7.0] - 2026-12-01

### Changed

- **BREAKING** Main fibers hand out main values: the callback of Fiber.join receives a main Result of a main FiberError, Fiber.joinEffect fails with a main FiberError, and FiberState's complete, isCompleteAnd, expectComplete and unwrapComplete set hand out main results; zip and joinEffect from the root and @sekhmet/effect/concurrency return a main Effect, and fork from @sekhmet/effect/execution a main Fiber (the mini ones are in effect/mini and fiber/mini). Drop the Result.fromMini and FiberError.fromMini conversions, and compare with the main constructors. Both forms take the same steps (#277).

## [0.6.0] - 2026-12-01

### Changed

- **BREAKING** Ask for @sekhmet/panic ^0.6.0, which is incompatible with the panic asked for before, and panic with its Panic, so a boundary of that release hands on what this package throws instead of wrapping it as a foreign throw. An older panic's instanceof Panic does not match it. Update your @sekhmet packages together: under a lockfile that holds @sekhmet/primordials 0.1.0, updating only some loads a second copy of it, and 0.1.0 and a newer copy can't read each other's structs, so a read across them fails with "Cannot read properties of undefined (reading 'variant')" (#164)

## [0.5.0] - 2026-12-01

### Changed

- **BREAKING** Main Effect's and, andThen, or and orElse keep the receiver's value and error, and take the next step's only where the receiver's is never: a call never makes a union. The input is still inferred from both steps. Two string-literal errors, null on a value type, a misspelled literal, an unknown, and a class the receiver's structurally fits no longer type-check; an explicit type argument widens

## [0.4.0] - 2026-12-01

### Changed

- **BREAKING** Chains of any depth run in linear time on a constant stack: operators return a fourth Continuation variant, Chained, with isChained, chained, expectChained and the rest of the set, so a match on a Continuation needs a Chained arm. Every operator costs a fiber two steps, whether it applies or passes the result on, where passing on cost one: 10 maps over a Failure or 10 orElses over a Success take 22 steps, not 12, a mapOr over a Failure 4, not 3, a throw in the outermost operator 3, not 4, and one under another 6, not 5; at a small fiber stepBudget this can change which side of a zip fails first and whether a cancel lands. An output that isn't a continuation now reaches every waiting operator as an exception

## [0.3.0] - 2026-11-30

### Changed

- **BREAKING** Main Effect's and, andThen, or and orElse infer what both steps supply, as mini's do, so a step that can't fail may be followed by one that can; types TypeScript can join (two string-literal errors, a class the other structurally fits) now join; Effect is declared in I, out T, out E
- **BREAKING** Success and Failure are generic in the input, value and error, as Ok and Err are, so they fit under any input; an explicit Failure<X>(error) still compiles, but X is now the value and the error is unknown, so write Failure<never, X>(error)

## [0.2.0] - 2026-11-30

### Changed

- **BREAKING** The fields of SchedulerOptions and RuntimeConfig, and the config of RuntimeParams and ExecutionContextParams, are readonly, so a checked stepBudget can't be replaced
- **BREAKING** Scheduler and Runtime panic on a stepBudget that isn't a positive integer or Infinity; 0, negatives and NaN looped forever, and fractions are refused too

## [0.1.1] - 2026-11-16

### Fixed

- Generate IDs with crypto.getRandomValues instead of crypto.randomUUID, so fork() and panics work on plain-HTTP browser pages
- Call a custom Scheduler schedule function without a receiver, so built-ins like queueMicrotask work on Cloudflare Workers
