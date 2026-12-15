---
id: D235
title: 'The variants are `Next`, `Done`, `Failed` and `Closed`'
status: superseded
date: 2026-12-08
decision-makers: []
scope: nun
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: [D188]
amends: []
amended_by: []
tags: []
aliases: ["nun P2"]
---

# D235: The variants are `Next`, `Done`, `Failed` and `Closed`

_Superseded by D1 (2026-12-08)._

The sketch's `error` variant is `Failed`, because a constructor function per
variant (#110) named `Error` would shadow the global `Error`. `Failed(error)`
still holds the error.

