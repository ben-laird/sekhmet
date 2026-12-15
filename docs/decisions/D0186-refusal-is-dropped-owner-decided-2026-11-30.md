---
id: D186
title: '`refusal` is dropped (owner decided, 2026-11-30)'
status: accepted
date: 2026-11-30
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
aliases: ["machine#19"]
---

# D186: `refusal` is dropped (owner decided, 2026-11-30)

`refusal()` read one variant, `Refused`, under its payload's name, which the
variant-name rule (#110; the patterns skill, "Every enum is structured like
`Option` and `Result`") retires. `refused()` already covers it:
`rejection.refused().map(({ refusal }) => refusal)` reads the same `Option`.
It is removed from mini and main with no alias (pre-1.0). `rejectedState`
and `rejectedEvent` stay: they span every variant, and a helper that spans
variants is named for what the group means.

