---
id: D16
title: '`ended` dispatches as the effect starts ending'
status: accepted
date: 2026-12-12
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
aliases: ["atum P6"]
---

# D16: `ended` dispatches as the effect starts ending

Confirmed by the owner (2026-12-14, #373).

On disposal it dispatches `Disposed()` when the effect's lifetime starts
ending (its `ending` signal), before the run's cleanups; on a panic it
dispatches `Panicked(payload)`, then ends the lifetime. Either way the
effect has closed its edges first.

