---
type: fix
packages:
  - "@sekhmet/effect"
---

A raw task that throws no longer stops its Scheduler: the rest of its turn runs, the scheduler ends Idle or Scheduled, and later fibers run. The throw still leaves the scheduler, once the turns that ran without a yield are over: on sync() later tasks run before it reaches run's caller, and several throws leave together as one AggregateError. An effect step that returns no continuation (undefined or null, from untyped code) ends its fiber Panicked with a MissingContinuation panic instead of throwing out of the turn, and a turn resumed after a yield reads Running. Nothing that worked before changes (#215).
