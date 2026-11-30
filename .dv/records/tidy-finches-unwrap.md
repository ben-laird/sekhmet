---
type: feat!
packages:
  - "@sekhmet/job"
---

Give JobEnd the full expect/unwrap set for each variant that holds a payload: expectSucceeded, unwrapSucceeded, unwrapSucceededOr and unwrapSucceededOrElse, and the same for Failed and Blocked (mini at @sekhmet/job/end/mini/unwrap, and as methods on the main JobEnd)
