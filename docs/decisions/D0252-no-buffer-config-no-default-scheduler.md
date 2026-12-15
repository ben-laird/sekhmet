---
id: D252
title: 'No buffer config, no default scheduler'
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
aliases: ["nun P19"]
---

# D252: No buffer config, no default scheduler

_Confirmed by the owner (2026-12-14, #373). The bounded edge is #372._

The sketch's `channel({ buffer })` was accepted and ignored. v1 takes only
`{ panics }`; buffer capacity and `onFull` are deferred (#113).

