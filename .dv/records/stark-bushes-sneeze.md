---
type: fix!
packages:
  - "@sekhmet/effect"
---

Main fibers hand out main values: the callback of Fiber.join receives a main Result of a main FiberError, Fiber.joinEffect fails with a main FiberError, and FiberState's complete, isCompleteAnd, expectComplete and unwrapComplete set hand out main results. Drop the Result.fromMini and FiberError.fromMini conversions, and compare with the main constructors. Main joinEffect takes two more fiber steps (#277).
