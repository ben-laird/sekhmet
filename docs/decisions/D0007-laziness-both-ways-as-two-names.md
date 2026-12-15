---
id: D7
title: 'Laziness both ways, as two names'
status: accepted
date: 2026-12-12
decision-makers: []
scope: atum
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["atum O7"]
---

# D7: Laziness both ways, as two names

`memo` is lazy: it detaches from its sources when unobserved, keeps its cache
and the versions it last saw, revalidates by pulling, and restarts by being
observed. `eagerMemo` is attached from creation and owned (built in phase
4, P26).

