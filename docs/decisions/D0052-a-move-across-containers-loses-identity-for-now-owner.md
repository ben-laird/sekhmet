---
id: D52
title: 'A move across containers loses identity, for now (owner, confirmed 2026-12-14, #373)'
status: accepted
date: 2026-12-14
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
aliases: ["atum S7"]
---

# D52: A move across containers loses identity, for now (owner, confirmed 2026-12-14, #373)

Built as recommended (the design's OQ-7). A draft placed back in its own
container (a reorder, a `splice`), or in a container rebuilt from it
(S21), keeps its lineage, and its view stays the same object. Placed
anywhere else, or a second time (by key order: the first key keeps the
lineage), it is cloned, a new node with no record, as any outside value
is: lineage needs a tree. Parent pointers, which would let a move keep its identity,
wait for store phase 4 and a scenario that needs them.

