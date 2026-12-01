---
type: fix!
packages:
  - "@sekhmet/effect"
---

ScheduleContext.turnIndex restarts at 0 each time an idle Scheduler gets work, instead of counting every turn since it was made, so throttled() yields a macrotask before the first turn of every burst and a fork on it always returns before the effect runs. Work that reaches an idle throttled scheduler one task at a time now waits for a macrotask every time, and a custom schedule that reads turnIndex sees it restart (#222).
