---
id: D59
title: 'A draft refuses what would make a node not plain, at the trap or the commit'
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
aliases: ["atum S14"]
---

# D59: A draft refuses what would make a node not plain, at the trap or the commit

At the trap: a symbol key, a non-index key or an invalid length on an
array, an accessor or a non-enumerable, read-only or non-configurable
property through `defineProperty`, `Object.freeze` (preventing
extensions) and a prototype change, each `atum/NotPlainData`. At the
commit: a hole in an array (a recipe may leave one while it works, as
long as it is filled by the end) and a draft placed inside itself, also
`atum/NotPlainData`. Either way nothing commits.

