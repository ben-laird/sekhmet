---
id: D189
title: Failures are values at the source (supersedes P3)
status: accepted
date: 2026-12-08
decision-makers: []
scope: nun
issues: []
changes: []
resolves: []
supersedes: [D236, D239]
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["nun D2"]
---

# D189: Failures are values at the source (supersedes P3)

A `Sender` has `send`, `done` and `close`; `fail` is gone. A source that can
fail sends `Result`s, `channel<Result<T, E>>`, and `failFast` lifts the
first `Err` into the end: `Receiver<T, Result<R, E>>`, ending with
`Ended(Ok(Err(error)))`. An `Ok` end is therefore not a success until the
value inside says so. A stream that can't fail has no `Err` arm (F5), and a
refusal is `Result<void, Closing>` (`Result<void, Ending>` since R16).

