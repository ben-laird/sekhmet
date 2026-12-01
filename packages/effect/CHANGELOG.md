# Changelog

All notable changes to this Package are documented in this file. The
format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this Package adheres to [Semantic Versioning](https://semver.org/).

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
