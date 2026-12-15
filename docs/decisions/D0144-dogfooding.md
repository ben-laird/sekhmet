---
id: D144
title: Dogfooding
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
aliases: ["job#3"]
---

# D144: Dogfooding

`scripts/ci`'s step graph (`graph.ts`, `step.ts`, `workflow.ts`, `types.ts`)
is both prior art and the first consumer. Once job can express it, the CI
runner moves onto job. The port hasn't happened yet;
`packages/job/src/ci-slice.test.ts` and `pipelines.test.ts` express a slice of
it.

