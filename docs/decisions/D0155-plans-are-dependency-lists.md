---
id: D155
title: Plans are dependency lists
status: accepted
date: 2026-11-19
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
aliases: ["job#14"]
---

# D155: Plans are dependency lists

Prototype review decisions, made on `feat/job-runif`; the work landed on
`feat/job` (#67).

- **A plan declares the job's dependencies:** needs in plain arrays and
  records, plus `undefined` for a need left out. Since plans see only the
  context and closures, which `run` already has, a plan can't compute
  anything `run` couldn't. Plain leaf values still type-check but are a
  documented, second-class escape hatch. Its papercuts are accepted: a
  non-`Struct` class instance is typed structurally and loses `#private`.
  There is no wrap API.
- **A guard may read only needs in its own plan, and reading one that isn't
  there is a graph error** before anything runs, as GitHub Actions' `if:`
  sees only `needs:`. This replaces a silent false. Rejected: guards pulling
  in what they read, which adds an implicit kind of edge and raises whether a
  guard-only read should block the job.
  - As built, a guard declares what it reads (`reads`), and each read must be
    an _unconditional_ need of the same plan: reading another `needsIf` is
    the same error (`UndeclaredGuardRead`). A hand-written guard whose `test`
    asks for anything outside its `reads` panics.
- **A plan that throws is a panic,** raised before anything runs, since the
  runner plans the whole graph first. Duplicate names, colliding `family`
  keys (`DuplicateKey`) and cycles (including through `needsIf`) are graph
  errors in the same pass.
- **`JobPlan` is removed.** `planJobs` is synchronous and returns the graph
  as data.

