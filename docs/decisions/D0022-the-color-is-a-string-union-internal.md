---
id: D22
title: 'The color is a string union, internal'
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
aliases: ["atum P12"]
---

# D22: The color is a string union, internal

Confirmed by the owner (2026-12-14, #373).

`Clean | Check | Dirty` is a private string-literal union on a hot path,
not an `Enum` class; it never leaves the package.

