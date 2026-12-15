---
id: D153
title: '`runIf` replaces `observer`, and plans become pure'
status: accepted
date: 2026-11-19
decision-makers: []
scope: job
issues: []
changes: []
resolves: []
supersedes: [D149]
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["job#12"]
---

# D153: `runIf` replaces `observer`, and plans become pure

This supersedes the observer and staged-plan parts of decisions
[8](D0149-plans-are-staged.md) and [11](D0152-prototype-review-decisions.md). It was
sketched in the playground first, then implemented on `feat/job` (#67).

- **One constructor.** `runIf` is a value on the job: `success()` (the
  default), `failure()`, `canceled()`, `always()`, or a hand-written
  `({ context, canceled, needs }) => boolean`. It is evaluated once the
  plan's needs settle. A job survives cancellation exactly when its `runIf`
  holds for a canceled run, as in GitHub Actions; there is no timing
  inference.
  - _Note (2026-12-13):_ Sekhmet writes American English (#351), so the
    condition and the `Canceled` variants are spelled with one l, and
    `canceled()` no longer matches GitHub Actions' `if: cancelled()`
    letter for letter.
- **`plan(p)` is pure and synchronous.** It only declares the graph:
  `p.needs(job)`, plus `p.needsIf({ job, when })` for a dependency that
  depends on an earlier outcome. `p.result`, `p.outcome` and `skip()` go;
  conditions live in `runIf`. A dry run therefore shows the whole graph,
  guards included.
- **Guards are self-describing values** (`succeeded`, `failed`,
  `succeededWith({ need, where, describe })`), so the dry run can print them.
  The owner accepts the extra noise.
- **`run` is typed by the condition:** under `success()` it gets the needs'
  values; under any other condition it gets their `JobOutcome`s.
- **A false `runIf`:** the default `success()` reports `Blocked` (or
  `Canceled`/`Skipped`, following the need), and any other condition
  reports `Skipped`. To be confirmed by dogfooding.
- **A guarded need that's pulled in and fails blocks its dependent**, as in
  GitHub Actions.
  - _Note (2026-11-19):_ the comparison is loose. What matches GitHub Actions
    is the blocking: a failed need blocks a `success()` job. GitHub Actions
    has no conditional needs, so `needsIf` itself has no counterpart, as the
    [concepts page](../../packages/job/docs/concepts.md#the-github-actions-mapping)
    says.
- **Use cases for our own pipelines** (worked in
  `packages/job/src/pipelines.test.ts`): the `deno task ci` graph; release as
  one graph generated from the workspace's imports; and compat's runtime list
  kept once in TypeScript and fed to both workflows as a dynamic matrix.
  GitHub Actions keeps triggers, VMs and permissions; the graph owns what
  runs.

