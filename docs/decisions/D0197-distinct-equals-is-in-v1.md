---
id: D197
title: '`distinct({ equals? })` is in v1'
status: accepted
date: 2026-12-08
decision-makers: []
scope: nun
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["nun F12"]
---

# D197: `distinct({ equals? })` is in v1

It drops each value equal to the last value it passed, compared with
`equals`, `Object.is` by default, as RxJS's `distinctUntilChanged` does.
The last value passed lives in the output's `operator` state, so each
receiver `distinct` returns compares from its own first value, and the end
passes through.

_Owner, 2026-12-09 (#317):_ it compares with the last value **passed**, not
the last value heard. For an equivalence (`Object.is`, case-insensitive
comparison) the two agree; for a tolerance they don't, and comparing with
the last value heard swallowed a slow drift forever (`|a - b| < 5` over
`0, 3, 6, 9, 12` passed only `0`). Comparing with the last value passed
makes a tolerance `equals` a jitter filter (`0, 6, 12`). There's no option
for the other behavior: passing a value when it jumps from the one just
before it is a different operator, a pairwise filter.

