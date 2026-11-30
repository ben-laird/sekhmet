---
type: fix
packages:
  - "@sekhmet/effect"
---

Scheduler and Runtime panic on a stepBudget that makes no progress (0, negative, NaN, or below 1 for a Scheduler) instead of looping forever
