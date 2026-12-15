---
id: D71
title: 'A panic counts as a failure, and passes through'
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
aliases: ["breaker#5"]
---

# D71: A panic counts as a failure, and passes through

_Extended by
[decision 16](D0082-a-report-that-panics-releases-the-trial-owner-decided-2026.md):
a panic while the result is being reported (the clock or a rule throwing)
settles the call `Panicked` too, and releases the trial's slot; and by
[decision 17](D0083-the-open-state-policy-runs-under-the-panic-boundary-owner.md):
an open-state policy that throws settles the turned-away call `Panicked`._

A guarded call whose recovery settles `Panicked` reports a `failure` (so a
panicking trial releases its slot and reopens the breaker), and the guard
settles with the same `Panicked`.

- **Alternative:** a panic doesn't count (a bug is not the dependency's
  health); a panicking trial would then need another way to free its slot.

