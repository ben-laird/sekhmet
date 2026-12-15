---
id: D174
title: Rejection names the state and the event
status: accepted
date: 2026-11-21
decision-makers: []
scope: machine
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["machine#7"]
---

# D174: Rejection names the state and the event

`Rejection<M>` is an enum (structured like `Option` since
[decision 16](D0183-rejection-is-structured-like-option-owner-decided-2026-11-24.md)):
`Unhandled({ state, event })`,
`Refused({ state, event, refusal })` and `Stale({ expected, state, event })`.
It carries the snapshots and the event, not just their kinds.

