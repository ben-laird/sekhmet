---
type: fix!
packages:
  - "@sekhmet/effect"
---

Main fibers hand out main values: the callback of Fiber.join receives a main Result of a main FiberError, Fiber.joinEffect fails with a main FiberError, and FiberState's complete, isCompleteAnd, expectComplete and unwrapComplete set hand out main results; zip and joinEffect from the root and @sekhmet/effect/concurrency return a main Effect, and fork from @sekhmet/effect/execution a main Fiber (the mini ones are in effect/mini and fiber/mini). Drop the Result.fromMini and FiberError.fromMini conversions, and compare with the main constructors. Main joinEffect takes two more fiber steps (#277).
