---
id: D147
title: Watching a run is an event hook
status: accepted
date: 2026-11-18
decision-makers: []
scope: job
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["job#6"]
---

# D147: Watching a run is an event hook

A run takes an `onEvent` callback that receives a discriminated union
(`Started`, `Finished` with its status, `Skipped`, `Blocked`, `Canceled`),
shaped like `@sekhmet/panic`'s hook. There are no global listeners.

As built, `JobEvent` also has `StepStarted`, `StepSucceeded` and `StepFailed`,
for `t.step` ([decision 11](D0152-prototype-review-decisions.md)).

