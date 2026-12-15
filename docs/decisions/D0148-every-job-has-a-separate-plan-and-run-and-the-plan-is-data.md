---
id: D148
title: 'Every job has a separate plan and run, and the plan is data (2026-11-18)'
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
aliases: ["job#7"]
---

# D148: Every job has a separate plan and run, and the plan is data (2026-11-18)

- `plan(p)` decides what the job needs and returns a plain value: handles from
  `p.needs(job)` plus any data it worked out, or `skip()`.
  - _Superseded by
    [decision 12](D0153-runif-replaces-observer-and-plans-become-pure.md)
    (2026-11-19):_ `skip()` is gone; whether a job runs is its `runIf`.
  - _Refined by [decision 14](D0155-plans-are-dependency-lists.md) (2026-11-19):_
    a plan is the job's dependency list, and "any data it worked out" is a
    second-class escape hatch.
- `run(t, plan)` receives that value with its top-level handles already
  resolved (`Handle<T> | undefined` arrives as `T | undefined`). Since
  [decision 13](D0154-typed-results-families-and-front-ends.md), needs resolve at
  any depth in plain arrays and records.
- The two stay separate on purpose:
  - the plan _describes_ the work, and `run` _interprets_ it;
  - a dry run can print each plan;
  - each half can be tested on its own;
  - `run` can't reach `p`;
  - a plan that is data can be hashed into a cache key later.
- The cost is returning plan-time data explicitly instead of capturing it,
  which is also a feature: everything that crosses from plan to run is
  visible in one value.
- Rejected along the way:
  - **`needs` awaited inside the run** (`Deno.test` style): the graph is
    unknown before the run, `Blocked` needs a thrown marker, and cycles show
    up only at run time.
  - **Fully static `needs`** (Zig style): needs can't depend on another job's
    result.
  - **A plan that returns its run function:** the closure captures `p`, and
    plan-time data stays hidden in it.

