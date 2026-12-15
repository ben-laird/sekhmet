---
id: D38
title: 'Entering `Panicked` ticks the version; the very same panic doesn''t (confirmed by the owner, 2026-12-13)'
status: accepted
date: 2026-12-13
decision-makers: []
scope: atum
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["atum P28"]
---

# D38: Entering `Panicked` ticks the version; the very same panic doesn't (confirmed by the owner, 2026-12-13)

- **Value → panic ticks,** so every reader holding the old version reruns
  (or, validating, counts it changed) and meets the panic.
- **Panic → value ticks,** whatever `equals` would say: `equals` is never
  handed a panic, and the value before the panic isn't compared (as P8
  had it). The compute after a panic gets `None` as its previous value.
- **Panic → panic ticks,** unless the payload is the very same object,
  which keeps the version as an equal value does: a memo that rethrows a
  source's cached panic while another source changed reruns none of its
  readers. A different panic, even with the same message, ticks.

The alternative was not to tick on entering `Panicked` and to make
validation look at the outcome instead; the version is already what every
reader compares, so the panic rides on it.

