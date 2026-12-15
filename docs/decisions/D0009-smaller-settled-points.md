---
id: D9
title: Smaller settled points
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
aliases: ["atum O9"]
---

# D9: Smaller settled points

- `changes` (phase 6) doesn't replay; a replaying form would be a second
  name (OQ-8).
- Build on nun's public API only (`channel`, `subscribe`,
  `Subscription.close`, `meta.audience()`, and since #344 `meta.node()`);
  don't change nun (OQ-1). atum keeps its source map behind one seam
  (`src/edges.ts`). _Re-worded 2026-12-13 (#344):_ the seam once read "so
  it could pull through nun's edges instead"; nun's event graph (nun R27
  to R30) gives atum labels and public counting, not a replacement for
  the map. An atum edge carries what a nun link can't: the version each
  source had when read, the order the pull walks, edges kept while a memo
  is detached (O7), and per-transaction snapshots. Moving those into nun
  would break O1 and nun's R26, so the map stays (P24).
- A nun lazy view restarting fresh while a memo revalidates its cache is
  accepted (OQ-2).
- The package is `@sekhmet/atum` (OQ-9).

