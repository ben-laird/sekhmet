---
type: fix!
packages:
  - "@sekhmet/effect"
---

The fields of SchedulerOptions and RuntimeConfig, and the config of RuntimeParams and ExecutionContextParams, are readonly, so a checked stepBudget can't be replaced
