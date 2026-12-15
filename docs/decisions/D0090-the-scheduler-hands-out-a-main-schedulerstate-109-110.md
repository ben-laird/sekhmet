---
id: D90
title: 'The scheduler hands out a main `SchedulerState` (#109, #110)'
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
aliases: ["effect#2"]
---

# D90: The scheduler hands out a main `SchedulerState` (#109, #110)

`Scheduler.state` returns the main `SchedulerState`: the scheduler module is
flat, and a module with no main/mini split hands out main values. The
scheduler builds its state with the main `Idle()` and switches its variant
in place, so the value it hands out is the one that changes.

