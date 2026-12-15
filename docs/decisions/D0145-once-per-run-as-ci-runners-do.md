---
id: D145
title: 'Once per run, as CI runners do'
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
aliases: ["job#4"]
---

# D145: Once per run, as CI runners do

Each run of the graph shares one cache, so a job runs once however many jobs
need it, at any depth, and every dependent gets the same result. A job value
can be run again in a separate, independent run.

- This matches GitHub Actions and GitLab CI, which run each job once per
  workflow run or pipeline.
- Reusing results _across_ runs stays opt-in and keyed, never implicit, as
  with `actions/cache`, "re-run failed jobs" and Turborepo/Nx input hashing.
  That's [open question 4](../design/job.md#open-questions).

[Decision 13](D0154-typed-results-families-and-front-ends.md) adds identity by
`(family, key)`, so jobs made on the fly dedupe too.

