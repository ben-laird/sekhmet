---
type: feat
packages:
  - "@sekhmet/job"
---

Give JobEnd the full expect/unwrap set for each variant that holds a payload: expect, unwrap, unwrapOr and unwrapOrElse for Succeeded, the primary variant, as Result has for Ok; expectFailed, unwrapFailed, unwrapFailedOr and unwrapFailedOrElse, and the same for Blocked (mini at @sekhmet/job/end/mini/unwrap, and as methods on the main JobEnd)
