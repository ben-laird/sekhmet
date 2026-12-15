---
id: D152
title: Prototype review decisions
status: accepted
date: 2026-11-18
decision-makers: []
scope: job
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["job#11"]
---

# D152: Prototype review decisions

Owner, 2026-11-18.

- **API-docs lint:** follow schema's precedent. Hand-written variant unions
  replace `Split`, and allowlist rows `until: "#11"` cover the unavoidable
  `Enum`/`Result`/`Struct` references. No re-exporting enum or primordials
  internals. _(2026-12-12: the rows are gone. #11 found that JSR doesn't
  flag a type from a sibling package, and readiness now lints every
  package's export set in one run, so neither does the gate.)_
- **Cleanup survives cancellation, and observers are declared.**
  _Superseded by
  [decision 12](D0153-runif-replaces-observer-and-plans-become-pure.md)
  (2026-11-19):_ a job's `runIf` decides whether it survives a cancel, and
  `observer` is gone.
  - An `always()`/`failure()`-style job is created with its own constructor
    (e.g. `observer({ name, plan, run })`). Its planner has only `context` and
    `outcome`, so the types guarantee it can't depend on anything that blocks.
    Under `failFast` or the run's signal, an observer always runs, with
    `t.signal` already aborted; ordinary jobs are canceled.
  - Rejected: inferring observers from what a plan awaits first. Behavior
    that depends on timing is the subtle kind of state the owner wants to
    avoid.
- **An error after an abort is `Failed`** unless it is the abort itself (the
  signal's reason, or an `AbortError`), so a second real bug isn't hidden.
- **`p.result` never leaves a plan suspended.** _Superseded by
  [decision 12](D0153-runif-replaces-observer-and-plans-become-pure.md)
  (2026-11-19):_ `p.result` is gone. It resolved to a `Result`: `Ok` with the
  value, or `Err` with the job's non-success outcome, and a plan that
  returned the `Err` made its job `Blocked`. The noisier code was preferred
  over a hidden, never-returning state.
- **`t.step({ name, run })`** takes one object, following the named-arguments
  rule.
- **Accepted** (the owner will confirm once seen running): a skipped need
  makes its dependent `Skipped`, a canceled need makes it `Canceled`
  (precedence: `Blocked` > `Canceled` > `Skipped`), and `continueOnError`
  exempts a job from `failFast`. Under
  [decision 13](D0154-typed-results-families-and-front-ends.md) this is exactly
  what `all` gives.

