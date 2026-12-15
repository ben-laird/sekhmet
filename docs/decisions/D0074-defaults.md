---
id: D74
title: Defaults
status: accepted
date: 2026-11-21
decision-makers: []
scope: breaker
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["breaker#8"]
---

# D74: Defaults

`trips` defaults to `consecutiveFailures(5)` and `probes` to
`cooldown(30_000)`. `clock` has no default: it is never `Date.now()` unless
passed.

