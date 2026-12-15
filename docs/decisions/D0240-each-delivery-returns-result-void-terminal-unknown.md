---
id: D240
title: 'Each delivery returns `Result<void, Terminal<unknown>>`'
status: superseded
date: 2026-12-08
decision-makers: []
scope: nun
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: [D190]
amends: []
amended_by: []
tags: []
aliases: ["nun P7"]
---

# D240: Each delivery returns `Result<void, Terminal<unknown>>`

_Superseded by D3 (2026-12-08): a refusal is `Result<void, Closing>`._

`send`, `done` and `fail` return a main `Result` (#109): `Ok`, or `Err` of the
terminal that already closed the node, so a sender learns why its value went
nowhere (`Done`, `Failed`, or `Closed` with its `by`). The terminal holds no
`T`, and its error type is erased to `unknown`, so `Sender` stays
contravariant in both `T` and `E`.

