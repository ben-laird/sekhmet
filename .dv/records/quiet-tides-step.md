---
type: feat!
packages:
  - "@sekhmet/effect"
---

sync and microtask from @sekhmet/effect/scheduler are schedules, not factories: each is a frozen ScheduleFn constant. They took no options and held no state, and passing one uncalled (schedule: microtask) type-checked but never stepped a fiber. Now the uncalled form is the correct one and calling either is a type error. No alias: replace sync() with sync and microtask() with microtask. macrotask, adaptive, throttled and batched, which take options, stay factories. (#364)
