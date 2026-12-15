---
id: D157
title: '`JobOutcome` is renamed `JobEnd`'
status: accepted
date: 2026-11-20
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
aliases: ["job#16"]
---

# D157: `JobOutcome` is renamed `JobEnd`

Owner, 2026-11-20 ([#87](https://github.com/ben-laird/sekhmet/issues/87)).
Earlier decisions keep the old name as history.

- **"Outcome" now names `@sekhmet/panic`'s three-channel `Outcome<T, E, P>`**
  (#86), what a panic boundary such as `catchUnwind` returns. (Since #311,
  2026-12-08, it has two variants, `Outcome<T, P>`; the rename stands.) Job's
  five-variant enum says how a job finished, so it takes the `-End` names
  lifetime already uses (`SetupEnd`).
- **The rename, as a clean break** (job is pre-1.0, so no aliases):
  `JobOutcome` → `JobEnd`, `JobOutcomeVariants` → `JobEndVariants`, and the
  feature `@sekhmet/job/outcome` (its `mini` barrel and single-module paths
  included) → `@sekhmet/job/end`. The variants, their constructors and the
  methods are unchanged.
- **The types named after outcomes follow:** `Outcomes<J>` → `JobEnds<J>`,
  `NeedOutcomes` → `NeedEnds` and `OutcomeView` → `EndView` (and, inside
  the package, `CountedOutcome` → `CountedEnd`, `NamedOutcome` → `NamedEnd`),
  so no exported type reads as a collection of panic's `Outcome`.
- **The fields keep "outcome",** a plain English word for a `JobEnd` value:
  `report.outcomes`, a condition's `{ outcomes }`, a guard's
  `view.outcome(need)` and the `Finished` event's `outcome`. `report.ends`
  and `view.end(need)` would read badly, `end` looking like a verb.
- **Out of scope:** changing the variants, such as whether `Failed` should
  become a `Panicked` built on `Outcome`. Job never consumes a panic
  boundary's result, so nothing in it moves to `Outcome`.

