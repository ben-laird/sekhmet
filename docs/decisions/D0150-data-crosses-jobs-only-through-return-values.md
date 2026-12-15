---
id: D150
title: Data crosses jobs only through return values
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
aliases: ["job#9"]
---

# D150: Data crosses jobs only through return values

- An upstream `run` returns a value, and a downstream plan declares
  `p.needs(upstream)`. That's the only channel, so every data flow is an edge
  visible in a plan.
- The resolved value is typed `Readonly`, because every dependent shares one
  object per run.
- Files cross as returned paths, like GitHub Actions artifacts; the runner
  copies nothing.
- Jobs can't stream to each other while both are running, and GitHub Actions
  can't either. Progress reaches a CLI through `onEvent` and `t.step`.

