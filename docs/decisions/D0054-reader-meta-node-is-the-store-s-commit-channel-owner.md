---
id: D54
title: '`reader.meta.node()` is the store''s commit channel (owner, confirmed 2026-12-14, #373)'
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
aliases: ["atum S9"]
---

# D54: `reader.meta.node()` is the store's commit channel (owner, confirmed 2026-12-14, #373)

Built as recommended (OQ-9). A store reader's `meta.node()` is the node of
the store's commit cell, labeled with the store's label, which ticks once
per update that changed the tree. No computation reads it in store phase 1, so
it has no listeners; the per-path `meta.nodeAt(select)`, a main
`Option<GraphNode>`, waits for store phase 5.

