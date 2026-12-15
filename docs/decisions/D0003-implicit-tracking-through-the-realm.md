---
id: D3
title: Implicit tracking through the realm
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
aliases: ["atum O3"]
---

# D3: Implicit tracking through the realm

Each cell holds its realm, and `a.get()` registers with the realm's current
computation. No module-level state: nun's P16 applies to atum too, and
readiness's module-level-state check covers `packages/atum/src`.

