---
id: D228
title: 'A node has a label (owner, 2026-12-13, #344)'
status: accepted
date: 2026-12-13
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
aliases: ["nun R29"]
---

# D228: A node has a label (owner, 2026-12-13, #344)

A graph of anonymous nodes is hard to read, in devtools and in a failing
test. Each node now carries a `label`, its handle's `label`, fixed when the
node is built.

- **Built-ins label their own nodes** (owner, question 4): `"map"`,
  `"filter"`, `"distinct"`, `"scan"`, `"debounce"`, `"batch"`,
  `"failFast"`, `"merge"`, `"switchLatest"`, `"mergeAll"` and
  `"closeWhenUnobserved"`. Combinators built from others take theirs:
  `stamp` and `unwrap` are `"map"`s, `firstWhere` reads a `"filter"`.
- **`channel` and `operator` take an optional `label`**, mini and main,
  beside the options they already take; a node nobody named has the label
  `undefined`. A presence stream's node has none (it is invisible, R27).
- **A label is a name, not an identity.** Two nodes may share one (every
  `map` is `"map"`); identity is the handle's (R27), and `snapshot` (R30)
  numbers nodes for a serializable picture.

