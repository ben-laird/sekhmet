---
id: D151
title: 'One read-only, typed context per run'
status: superseded
date: 2026-11-18
decision-makers: []
scope: job
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: [D156]
amends: []
amended_by: []
tags: []
aliases: ["job#10"]
---

# D151: One read-only, typed context per run

_Superseded by
[decision 15](D0156-a-context-factory-and-cleanup-with-three-owned-lifetimes.md)
(2026-11-19):_ `defineJobs((meta, { job, cleanup }) => ctx)` replaces
`defineJobs<C>()`, `runJobs`/`planJobs` take `meta` in place of `context`,
and each job builds its own context just before its run.

Provisional: the owner will confirm once the prototype exists.
`defineJobs<C>()` fixes `C`, and `runJobs({ context })` supplies it. It's for
a logger and config, not for passing data between jobs.

