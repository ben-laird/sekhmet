---
id: D91
title: Fiber and scheduler states change in place
status: accepted
date: 2026-11-30
decision-makers: []
scope: effect
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["effect#3"]
---

# D91: Fiber and scheduler states change in place

A fiber's `FiberState` and a scheduler's `SchedulerState` are switched in
place as they run (the struct's variant is replaced), not replaced by new
values. Their predicates narrow as every enum's do, but the narrowing holds
only until the fiber steps or the scheduler moves again. The enums' docs say
so. Making them immutable snapshots, as breaker's `BreakerState` is, is left
to a separate issue (owner, 2026-11-30).

