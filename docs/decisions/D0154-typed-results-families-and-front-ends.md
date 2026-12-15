---
id: D154
title: 'Typed results, families and front ends'
status: accepted
date: 2026-11-19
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
aliases: ["job#13"]
---

# D154: Typed results, families and front ends

Sketched in the playground first, then implemented on `feat/job` (#67).

- **`JobOutcome` gets methods** through the repo's main/mini split
  (`gen:main`), mirroring `Result`'s names (_renamed `JobEnd`, at
  `@sekhmet/job/end`, by
  [decision 16](D0157-joboutcome-is-renamed-jobend.md); the text below keeps the
  old name_):
  - variant predicates (`isSucceeded`, `isSucceededAnd`, `isFailed`, …), all
    type guards shaped like `Result`'s `isOk`;
  - two complement pairs, so `!a.isX()` always means the opposite:
    `isPassing` (Succeeded, Skipped) / `isFailing` (Failed, Blocked,
    Canceled), and `isHealthy` (Succeeded, Skipped, Canceled) /
    `isUnhealthy` (Failed, Blocked). Canceled is healthy but failing;
  - `value()`, `error()`, `blockedBy()` as `Option`s (_renamed `succeeded()`,
    `failed()` and `blocked()` by [18](D0159-jobend-s-accessors-are-named-after-their-variant-owner.md)_); `map`;
    `toResult(): Result<T, JobOutcome<never>>`;
    `catchFailure(): JobOutcome<Result<T, unknown>>` with `Failed` eliminated
    from the type (#109, 2026-11-29: main's holds a main `Result`, which
    gen-main's return mapper converts, re-applying the narrowing);
  - `all(record)`, a function: every success gives the values keyed the
    same, else unhealthy (`Blocked`, naming the keys) beats `Canceled` beats
    `Skipped`. The default `runIf` is built on it;
  - **no `match` method or function**: matching is the one place code uses
    enum's root `match(outcome)({ … })`;
  - constructors take the success type, `Skipped<number>()`, as enum's
    `None<T>()` does.
- **Roots are a record, and the report mirrors it**, as `Promise.all` mirrors
  its input: `runJobs({ jobs: { gate, cleanup } })` gives
  `report.outcomes.gate: JobOutcome<T>`. Every job reached stays in an
  untyped `report.all` for renderers. Record only, no tuple form.
- **Jobs made on the fly are first-class.** A keyed `family({ key, define })`
  gives the same job for the same key, so the runner dedupes by
  `(family, key)` with no cache. It covers recursion (a package's publish
  needs its dependencies') and the matrix
  ([open question 1](../design/job.md#open-questions)).
- **Needs nested in plain arrays and records resolve in place, at any
  depth.** This is provisional: the owner will judge it in practice.
- **Front ends only consume events.** The core emits plain-data events and a
  typed report, and knows nothing of argv, stdout, `Deno` or the DOM. A
  terminal front end takes an injected `write`, and an existing CLI wires
  argv to roots itself. A web UI folds the events with a pure reducer.
  Execution strategies (sequential, one VM per job) are out of scope. No
  front end is built yet.
- **Events stay an enum** (`JobEvent`), with no methods for now. Crossing a
  wire (to a web front end) waits on #48, which serializes all enums; job
  adds no `toJSON`/`fromJSON` of its own. _Superseded in part by
  [17](D0158-jobevent-and-grapherror-are-structured-like-option.md): events now
  have constructors, predicates, accessors, unwraps and a main with methods.
  The wire format still waits on #48._

