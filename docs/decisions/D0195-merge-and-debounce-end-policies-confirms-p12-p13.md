---
id: D195
title: '`merge` and `debounce` end policies (confirms P12, P13)'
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
amended_by: [D202, D221]
tags: []
aliases: ["nun D8"]
---

# D195: `merge` and `debounce` end policies (confirms P12, P13)

Both stand as they were, read through D1: the first failed end (`Panicked`,
or an `Err` end) ends a merge at once, and the last clean end ends it. `merge`
takes an array, `a.merge([b, c])`, or options,
`a.merge({ inputs: [b, c], onErr })`; both infer the inputs as a tuple
(F1). The policy was first `"end" | "retire"`; after the review it is
`"stop" | "drain"` (R3).

