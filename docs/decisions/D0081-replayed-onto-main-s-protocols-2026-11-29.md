---
id: D81
title: Replayed onto main's protocols (2026-11-29)
status: accepted
date: 2026-11-29
decision-makers: []
scope: breaker
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["breaker#15"]
---

# D81: Replayed onto main's protocols (2026-11-29)

`proto/breaker-v3` replays the breaker onto `proto/machine-v2` (the machine
on main) and brings it to main's rules. No numbered decision changed; each
change follows a rule the owner set for every package:

- **`PanicBoundary`** (#114, #125): `BreakerOptions["panics"]` is
  `@sekhmet/panic/mini`'s `PanicBoundary`, which the root's runtime
  satisfies, since the machine no longer exports its own alias. The
  breaker catches nothing itself (_until decision 17, which runs
  `whenOpen` under it_): its rules run as the machine's handlers,
  under the machine's one `catchUnwind` (machine decision 18), and a
  guarded recovery's panic still settles `Panicked` and counts as a
  failure (decision 5).
- **Main values** (#109, decision 12): a guard is main
  `@sekhmet/issue`'s `Recovery`, so a guarded call is a main `Vow` of a
  main `Outcome`; the machine's sends are main too. Examples and the
  README read them with methods (`.wait()`, `.unwrap()`). Internals still
  read vows and outcomes with mini functions.
- **Generated mains** regenerated with main's gen-main: the
  `unwrap…OrElse` fallbacks of `BreakerState` and `GuardError` are now
  given a main value.
- **`FailureMode`** comes with it, as `@sekhmet/enum/failure-mode`: it
  isn't on main yet, and already had the `Option`-style structure (#110).
- **Pinned** in `src/breaker.test.ts` ("a breaker hands out main values":
  a guarded call is a main `Vow`).

