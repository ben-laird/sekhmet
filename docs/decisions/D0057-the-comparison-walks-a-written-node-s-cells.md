---
id: D57
title: The comparison walks a written node's cells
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
aliases: ["atum S12"]
---

# D57: The comparison walks a written node's cells

The design compares only assigned keys that have a cell. Prepare instead
compares every cell of each node the recipe wrote (a modified draft),
which gives the same marks with no per-key bookkeeping in the traps; its
cost is the written nodes' cell counts, below the copy cost of the same
nodes for arrays. Unwritten nodes are never compared.

