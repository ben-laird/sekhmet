---
id: D60
title: A view assigned into a draft copies its node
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
aliases: ["atum S15"]
---

# D60: A view assigned into a draft copies its node

A store's own view assigned into a draft is copied from its node,
untracked, rather than through its traps (which would track inside an
effect); a view of another store goes through the traps like any
outside value. A row placed through a view loses its identity, as S7's
copies do.

