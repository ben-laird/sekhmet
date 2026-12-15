---
id: D229
title: '`snapshot` walks the graph into plain data (owner, 2026-12-13, #344)'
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
aliases: ["nun R30"]
---

# D229: `snapshot` walks the graph into plain data (owner, 2026-12-13, #344)

A handle reads one node as it is now; devtools and tests want a picture
of many at once, one they can serialize, diff and compare.

- **`snapshot({ from, direction, depth? })`** (`@sekhmet/nun/graph`, owner
  question 1's "plus snapshot") walks breadth-first from `from`: `"down"`
  through listeners' operator nodes, `"up"` through sources, `"both"`
  either way, at most `depth` links out.
- **Plain data only** (the owner's representation rule, R27): nodes are
  `{ id, label, ended, observers, subscribers }` and links
  `{ from, to }`, from the node read to the node reading it. No handle,
  no function: a snapshot survives `JSON` unchanged.
- **Ids are dense, in walk order** (confirmed by the owner (2026-12-14, #373); the design's
  question 3's "plus dense ids from `snapshot`"): the starting nodes
  first, then each node as the walk reaches it, so the same graph always
  gives the same snapshot, with no counter kept anywhere. Links are those
  between nodes walked, ordered by the reading-from node's id, then by the
  order its listeners attached; one per link.
- **A bad `depth` panics** when `snapshot` is called, as `batch`'s bounds
  do (R25): `nun/InvalidSnapshotDepth` unless it is a whole number of at
  least 0. `0` takes only the starting nodes.
- It costs time in what it walks, paid by the caller; nothing is kept.

