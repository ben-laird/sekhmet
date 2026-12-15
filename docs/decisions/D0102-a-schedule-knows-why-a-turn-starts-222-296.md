---
id: D102
title: 'A schedule knows why a turn starts (#222, #296)'
status: accepted
date: 2026-12-02
decision-makers: []
scope: effect
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["effect#14"]
---

# D102: A schedule knows why a turn starts (#222, #296)

`throttled` ran a turn synchronously unless `turnIndex % turnsPerTick` was 0,
and `batched` chose a microtask or a macrotask from `stepsLastTurn`. The
scheduler never resets either when it goes idle, so how a burst of work started
from `Idle` depended on what ran before it. On `throttled` that broke a promise:
on a scheduler that had run before, `fork` could run its effect before it
returned, so code after `fork` (a `join`, a timeout) ran after the effect had
started or finished. With 1,000 forks one at a time on the default `throttled`,
the effect ran inside `fork` 750 times.

The scheduler now tells the schedule why it dispatches a turn:
`ScheduleContext.reason` is a `TurnReason`, `"Started"` (`Scheduler.run`
reached it `Idle`), `"Resumed"` (the new `Scheduler.resume` reached it `Idle`)
or `"Continued"` (tasks were left when the last turn ended). A fiber resumes
through `resume` once an `Async` step resolves, and `fork` starts it through
`run`, so a `"Resumed"` turn is a fiber going on after an await on an idle
scheduler. A fiber whose step budget runs out reschedules itself through
`resume` too, since it is going on with its own work, but it does so inside its
own turn, with the scheduler `Running`, so that only queues it and the next
turn is `"Continued"`, as it would be with `run`. _Decided by the owner,
2026-12-02 (#222)._

**`throttled` runs a `"Started"` turn on a microtask** where its count would run
it at once, and keeps its macrotask every `turnsPerTick` turns. So `fork` always
returns before its effect runs, whatever ran before, while a fiber resuming from
an await carries on synchronously as the count allows. Every built-in schedule
but `sync` now returns from `fork` first. _Decided by the owner, 2026-12-02
(#222)._

**`batched` runs every `"Started"` turn on a microtask**, as it did a new
scheduler's first turn; a `"Resumed"` or `"Continued"` turn reads
`stepsLastTurn`. A burst of new work from `Idle` starts the same way after a
light burst and after a heavy one. _Decided by the owner, 2026-12-02 (#296)._

A first version sent every turn but a `"Continued"` one to a microtask, so a
fiber awaiting in a loop chained microtasks for ever, each await a light
`"Resumed"` turn, and a 0 ms timer never fired (in 100,000 awaits; the rule
before #296 let it fire after 2). Review caught it before merging, so only
`"Started"` counts as a fresh burst. _Decided by the owner, 2026-12-02
(#296)._

**Breaking:** `reason` is a required field of `ScheduleContext`, so code that
builds one by hand, such as a test calling a `ScheduleFn` directly, has to
give it.

Medians of 15 runs on the default `throttled`, for 1,000 forks one at a time
and for one fiber awaiting 1,000 times:

| Fix                                         | 1,000 forks | 1,000 awaits |
| ------------------------------------------- | ----------- | ------------ |
| None (main before this change)              | 581 ms      | 580 ms       |
| Restart the count when the scheduler idles  | 2,398 ms    | 2,373 ms     |
| A microtask for a `"Started"` turn (chosen) | 569 ms      | 567 ms       |
| A macrotask for every `"Started"` turn      | 2,264 ms    | 568 ms       |

Alternatives ruled out:

- **Restart the count when the scheduler idles** (#222's first proposal), so
  every burst's first turn yields a macrotask, as a new scheduler's does. It
  fixes `fork`, but a fiber resuming from an await also starts a burst, and
  paying a macrotask for each made both workloads about four times slower.
- **A macrotask for every `"Started"` turn.** It gives the strongest guarantee,
  every fork waits for the event loop, and resumed fibers keep their speed, but
  one-at-a-time forks are about four times slower. A microtask is enough to keep
  the effect out of `fork`'s caller. The stronger guarantee is a doc-tested
  recipe, a schedule that wraps `throttled` (recipes, "Start every burst with a
  macrotask"), not a built-in option. An option may be added later; adding one
  is not breaking.

