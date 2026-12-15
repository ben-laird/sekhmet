---
id: D39
title: '`peek()` rethrows a cached panic (confirmed by the owner, 2026-12-13)'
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
aliases: ["atum P29"]
---

# D39: `peek()` rethrows a cached panic (confirmed by the owner, 2026-12-13)

`peek()` is an untracked read of the memo's value, and a panicked memo has
none to give, so it rethrows the same panic as `get()`, untracked. The
alternative, a `peek` that returns the last good value or `undefined`,
would hand out a value the memo's own readers never see.

