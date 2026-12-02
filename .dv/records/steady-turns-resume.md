---
type: fix
packages:
  - "@sekhmet/effect"
---

A raw task that throws no longer stops its Scheduler: the rest of its turn runs, the scheduler ends Idle or Scheduled, and later fibers run. The throw still leaves the scheduler, once the turns that ran without a yield are over: on sync() later tasks run before it reaches run's caller, and several throws leave together as one AggregateError. An effect step that returns anything but a continuation (from untyped code: undefined, a Promise from an async function, a number, a plain object, a bare Result) ends its fiber Panicked with a NotAContinuation panic that names what it got, instead of throwing out of the turn and stopping the scheduler or leaving the fiber Running. An Async resolved with undefined during its setup no longer leaves its fiber Suspended for good (#301). A turn that continues after a yield reads Running. Nothing that worked before changes (#215).
