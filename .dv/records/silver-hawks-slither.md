---
type: fix!
packages:
  - "@sekhmet/effect"
---

Scheduler and Runtime panic on a stepBudget that isn't a positive integer or Infinity; 0, negatives and NaN looped forever, and fractions are refused too
