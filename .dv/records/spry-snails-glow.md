---
type: fix!
packages:
  - "@sekhmet/effect"
---

A schedule now learns why each turn starts: ScheduleContext.reason is a TurnReason, "Started" (Scheduler.run reached an idle scheduler), "Resumed" (the new Scheduler.resume did) or "Continued" (tasks left after a turn), and fibers go on through resume after an Async resolves and after their step budget runs out. throttled runs a Started turn on a microtask where its count would have run it at once, so fork always returns before its effect runs, however much ran on the scheduler before (#222). batched starts every burst of new work (a Started turn) on a microtask, whatever the last burst ran, while a fiber resuming after a light turn still backs off to a macrotask (#296). Breaking: a hand-built ScheduleContext now needs a reason.
