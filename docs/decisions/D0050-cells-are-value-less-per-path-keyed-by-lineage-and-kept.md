---
id: D50
title: 'Cells are value-less, per path, keyed by lineage, and kept while their node lives (owner, 2026-12-13)'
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
aliases: ["atum S5"]
---

# D50: Cells are value-less, per path, keyed by lineage, and kept while their node lives (owner, 2026-12-13)

- **A cell is a `SignalCell<void>` with `equals: () => false`,** used only
  for its version and marks; a commit writes it through `graph.ts`'s
  `write`, which enlists, ticks and marks. It holds no value, because a
  cell made lazily inside a transaction would keep a tentative value
  after a rollback.
- **Made on the first tracked read** of a (node, key): an untracked read
  allocates nothing. `in` tracks the key's presence cell, and listing
  keys the node's keys cell (an array's is its `length` cell); S20 says
  why (owner, 2026-12-13).
  A symbol key and an array's prototype keys (`map`, `Symbol.iterator`)
  are untracked; on an object every string key is tracked, even one named
  like a prototype's (`constructor`, `toString`), since a recipe may add it
  as an own key (fixed after review, 2026-12-13: as first built, such a
  key was never tracked, so adding it reran nothing).
- **Keyed by lineage,** not by path or raw identity: each node has a
  record (`{ current, cells, view }`), and a copy-on-write copy inherits
  its base's record, so a view stays the same object across edits and
  moves within its list. A path key would follow the index, not the item;
  raw identity fails because copy-on-write renews every ancestor.
- **Kept while their node lives (Solid's behavior),** never cleaned up: a
  detached memo keeps its edges and revalidates by version (P4), so a
  dropped and remade cell would leave it on a cell that never ticks.
  So is a cell for a key that isn't there (a tracked miss, or `in`): a
  reader probing a dictionary for many absent keys grows its record by a
  cell each, kept for the node's life. Retiring cells waits for the
  benchmark.

