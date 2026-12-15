---
id: D207
title: Bugs the reviews found (fixed)
status: accepted
date: 2026-12-08
decision-makers: []
scope: nun
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["nun R5"]
---

# D207: Bugs the reviews found (fixed)

- **S1, merge order.** The operator rewrite subscribed `merge`'s other arms
  before `self`, so of arms that had already ended, a different one's end
  won. An operator now hears its source before `start` runs and holds what
  it hears until `start` returns; `merge` subscribes every arm, `self`
  first, in `start`, as it did before the rewrite. Over a shared upstream,
  each arm's value passes on as the upstream delivers it: a view mapped
  from it before the merge was built hears it first, in either order.
  _Owner, 2026-12-08:_ operators stay eager, attaching when they're built,
  so on a shared upstream construction order decides who hears first
  (`[10, 1]`), as before the redesign; a test pins it and the README says
  so.
- **S5, release.** An operator's `release` ran only on close, so a timer
  outlived the output's end. It now runs once, on the first of the end and
  the close.

