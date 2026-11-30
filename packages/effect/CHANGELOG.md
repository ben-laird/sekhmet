# Changelog

All notable changes to this Package are documented in this file. The
format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this Package adheres to [Semantic Versioning](https://semver.org/).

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
