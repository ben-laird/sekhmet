---
id: D15
title: 'An effect runs at once, inside its own transaction'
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
aliases: ["atum P5"]
---

# D15: An effect runs at once, inside its own transaction

Confirmed by the owner (2026-12-14, #373).

`effect(...)` runs the body before returning, even inside a `batch`. The
first run is a transaction, so a write it makes flushes when `effect`
returns (and a self-feeding first run converges or hits the cap there).
Since P18 that is a hold outside a transaction, and part of the open one
inside it.

