---
id: D56
title: Paths start at `$`
status: accepted
date: 2026-12-13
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
aliases: ["atum S11"]
---

# D56: Paths start at `$`

An issue's path reads like JSONPath, from `$`: `$.cart.items[2].qty`,
`$["odd key"]`, `$[Symbol(s)]`. A cell's label (S8) replaces the `$`
with the store's label.

