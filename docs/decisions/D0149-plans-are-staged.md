---
id: D149
title: Plans are staged
status: superseded
date: 2026-11-18
decision-makers: []
scope: job
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: [D153]
amends: []
amended_by: []
tags: []
aliases: ["job#8"]
---

# D149: Plans are staged

_Superseded by
[decision 12](D0153-runif-replaces-observer-and-plans-become-pure.md)
(2026-11-19):_ plans are pure and synchronous, and no longer await results.

- A plan may `await p.result(job)` when a result changes what it needs, as
  with Ninja's `dyndep`. `p.needs` is the default, because it doesn't delay
  planning.
- The runner calls every plan first. Plans that await nothing settle at once,
  which gives the static graph and a dry run. Plans that await a result are
  reported as pending on that job.
- Cycles are caught at planning time, across both `needs` and plan awaits.

