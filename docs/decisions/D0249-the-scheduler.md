---
id: D249
title: The scheduler
status: accepted
date: 2026-12-08
decision-makers: []
scope: nun
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: [D220]
tags: []
aliases: ["nun P16"]
---

# D249: The scheduler

_Confirmed by the owner (2026-12-14, #373), as amended and superseded below._

- `schedule({ work, delay })` takes one object (named arguments), and returns
  a `Cancel` that says whether it canceled pending work.
- A delay must be finite and not negative; anything else is a panic.
- `realScheduler()` is a function returning a `Scheduler` over `Date.now`,
  `setTimeout` and `clearTimeout`; `VirtualScheduler` is a class holding its
  clock and queue. Tasks due at the same time run in the order they were
  scheduled, and a task that throws propagates out of `run()`.
- Nothing has a default scheduler, and no nun module holds state: nun's
  source is now under the readiness check for module-level mutable state,
  beside schema's.

_Amended (owner, 2026-12-09, #325):_ `VirtualScheduler` gains
`pending(): readonly number[]`, the due times of its pending tasks in run
order, as a fresh frozen snapshot, so a test can see that a release canceled
its timer. The `Scheduler` interface and `realScheduler()` are unchanged.

_Amended (2026-12-12, #339, R23):_ `VirtualScheduler` gains
`advanceBy(ms)`, `runAsync()` and `advanceByAsync(ms)`, and every drive,
`run()` included, panics with `nun/RunawayTimeline` past
`VIRTUAL_TASK_LIMIT` tasks. Its constructor takes `{ turn }`, what the
async drives await between tasks (`macrotaskTurn` by default).
_Amended (2026-12-13, #113, R23):_ the default is a fresh
`defineMacrotaskTurn()`, which checks that a message is a macrotask and
falls back to `setTimeout(0)` where it isn't (workerd).

