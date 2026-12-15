---
id: D73
title: Turnaway reasons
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
aliases: ["breaker#7"]
---

# D73: Turnaway reasons

`Turnaway` is `{ state, reason }`, with `reason` `"cooling down"` (open,
before the probe rule allows a trial), `"trial in flight"` (half open) or
`"busy"` (the breaker moved while the call was being admitted, which only a
re-entrant call can cause).

