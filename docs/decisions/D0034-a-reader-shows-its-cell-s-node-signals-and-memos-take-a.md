---
id: D34
title: 'A reader shows its cell''s node; signals and memos take a label (owner, 2026-12-13, #344)'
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
aliases: ["atum P24"]
---

# D34: A reader shows its cell's node; signals and memos take a label (owner, 2026-12-13, #344)

- **`SignalReader` gains a read-only `meta: { node }`** (owner, the nun
  design's question 9, reversing the 2026-12-12 choice not to widen the
  API): `node()` is the main `GraphNode` handle (nun R27: a handle per
  form; atum hands out main values) of the channel the cell's change
  marks travel on, a representation of it, never a way in (nun R27), so it
  grants nothing a reader didn't have. `meta` is set once per reader, so
  reading it allocates nothing beyond the handle nun builds on first ask.
  A memo's reader has one too.
- **What it shows.** Each computation reading the cell now is one of its
  `listeners()`, a `Subscriber()`, since an atum edge is a nun
  subscription, so a test counts edges with `listeners().length`. atum's
  graph isn't drawn connected (a memo's node doesn't list the cells it
  reads as sources): that would need nun's `follow` (nun R28), which
  `OperatorSink` doesn't offer users, and atum builds on nun's public API
  only (O9).
- **`signal` and `memo` take an optional `label`**, passed to the cell's
  channel, so the node's `label` is the cell's.
- **The source map stays** (O9, re-worded): nun's graph gives labels and
  public counting, not versions, read order, detached edges or
  transaction snapshots.

