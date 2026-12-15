---
id: D51
title: 'A commit is pure, then applied under one hold (owner, 2026-12-13)'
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
aliases: ["atum S6"]
---

# D51: A commit is pure, then applied under one hold (owner, 2026-12-13)

An update prepares first: it builds the next tree and the list of cells
whose (node, key) changed, validating as it goes, and changes nothing.
Then it applies inside a `hold`: each record moves to its new node, and
each changed cell is written. So no effect sees half an update, every
update flushes once, and inside a transaction every change is enlisted
(the records by their own participant, the cells by `write`). A recipe
that throws commits nothing.

Changed paths come from the draft's recorded writes, not a full diff: only
the nodes the recipe wrote are compared, and only at the keys that have a
cell. "Changed" is `Object.is` for leaves and a different lineage for
child nodes, so editing item 2's name reruns readers of `.name`, not
readers of `items[2]`; writing x then y then x marks nothing.

