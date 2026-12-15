---
id: D146
title: 'Failure follows `scripts/ci`''s statuses, but conditions are code'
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
aliases: ["job#5"]
---

# D146: Failure follows `scripts/ci`'s statuses, but conditions are code

- `run` is called only when every handle the plan declared has resolved. A
  failed or blocked need makes the job `Blocked`, which is decided before its
  run starts.
- _Superseded by
  [decision 12](D0153-runif-replaces-observer-and-plans-become-pure.md)
  (2026-11-19):_ `scripts/ci`'s conditions become ordinary code in the plan:
  - `always`: the plan asks for `p.outcome(job)`, which never blocks.
  - `failure`, or a predicate: the plan checks the outcome and returns
    `skip()`.

  Conditions are now a `runIf` value on the job, and `p.outcome` and `skip()`
  are gone.
- `continueOnError` stays an option on the job. It affects the run's verdict,
  not the graph.
- Unrelated siblings keep running.
- A run-level `failFast` option aborts the rest through their signals.

