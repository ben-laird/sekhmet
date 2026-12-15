---
id: D77
title: 'The trial closes at the generation its handler sees (owner decided, 2026-11-24)'
status: accepted
date: 2026-11-24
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
aliases: ["breaker#11"]
---

# D77: The trial closes at the generation its handler sees (owner decided, 2026-11-24)

A handler's `Arrival` carries the machine's `generation`
([machine decision 14](../design/machine.md)), so `HalfOpen`'s `success` handler
closes the breaker at `generation + 1`: the `toGeneration` of the
transition it makes, which is the generation the new `Closed` snapshot
holds. The era no longer depends on the trial's admission generation
still being the machine's when its result arrives.

- **Why:** the era is read from the machine at the moment it closes,
  instead of reasoned from what `HalfOpen` refuses in between.
- **Unchanged:** the era is still the generation of the `Closed` snapshot
  that began it, so the `Closed({ failures: 0, era: 6 })` assertions
  stand.

