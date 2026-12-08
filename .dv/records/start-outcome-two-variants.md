---
type: feat!
packages:
  - "@sekhmet/lifetime"
---

Resource.start returns a Vow<Outcome<Lifetime<T, C>>> on @sekhmet/panic's two-variant Outcome (was Vow<Outcome<Lifetime<T, C>, never, unknown>>): Ok with the lifetime, or Panicked when init panicked. (#311)
