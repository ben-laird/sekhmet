---
id: D70
title: A result carries how its call got through
status: accepted
date: 2026-11-21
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
aliases: ["breaker#4"]
---

# D70: A result carries how its call got through

_The admission also records its generation since
[decision 10](D0076-an-admission-records-its-generation-owner-decided-2026-11-24.md),
which closes the gap noted below._

`success` and `failure` carry an `Admission`, `"closed"` or `"trial"`. A
call let through while closed can finish after the breaker opened and went
half open; without the admission, its result would be taken for the
trial's. `HalfOpen` refuses a closed-era result (`"not the trial"`), and
`Open` has no handler for one (`Unhandled`), so a straggler never moves the
breaker. `probe` and `trial` carry nothing.

- **Found while building it:** the sketch in `@sekhmet/machine`'s examples
  had this bug; the "a call let through while closed is never taken for the
  trial" test pins the fix.
- **Not covered** (_fixed in decision 10, 2026-11-24_): a straggler from
  an earlier closed era, arriving in a later one, still counts there. An
  era counter in the admission would fix it.
- **Alternative:** `failure` carries the error, so a trip rule could ignore
  some errors. Deferred with the failure-rate window.

