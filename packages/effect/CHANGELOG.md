# Changelog

All notable changes to this Package are documented in this file. The
format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this Package adheres to [Semantic Versioning](https://semver.org/).

## [0.2.0] - 2026-11-30

### Changed

- **BREAKING** The fields of SchedulerOptions and RuntimeConfig, and the config of RuntimeParams and ExecutionContextParams, are readonly, so a checked stepBudget can't be replaced
- **BREAKING** Scheduler and Runtime panic on a stepBudget that isn't a positive integer or Infinity; 0, negatives and NaN looped forever, and fractions are refused too

## [0.1.1] - 2026-11-16

### Fixed

- Generate IDs with crypto.getRandomValues instead of crypto.randomUUID, so fork() and panics work on plain-HTTP browser pages
- Call a custom Scheduler schedule function without a receiver, so built-ins like queueMicrotask work on Cloudflare Workers
