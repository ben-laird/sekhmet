---
id: D66
title: 'Reassign idioms keep identity, as Immer''s do (owner, 2026-12-13; rule confirmed by the owner, 2026-12-13)'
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
aliases: ["atum S21"]
---

# D66: Reassign idioms keep identity, as Immer's do (owner, 2026-12-13; rule confirmed by the owner, 2026-12-13)

As first built, `d.items = d.items.filter(...)`, `[...d.items, x]` and
`d.items.concat(...)` assigned a plain array holding this update's
drafts, which entry cloned, through the drafts' traps: every kept row
lost its lineage and view, and every reader of the list reran. The
owner's decision: such drafts are finalized in place, so kept rows keep
their lineage and views and only what changed reruns. Built so:

- **A rebuilt container continues the draft it replaces.** When a plain
  container of the same kind (array or object) is assigned over a draft,
  and holds at least one draft whose parent is that draft, entry makes it
  a draft with the replaced draft's base, a copy holding the container's
  entries (this update's drafts as they are, anything else validated and
  cloned), modified from the start. So the list keeps its lineage and its
  view; the commit compares it with its base, so only the length's and
  the moved indices' readers rerun.
- **The replaced draft's children count as the rebuilt one's:** placed in
  it, they keep their lineage, like a reorder (S7). A draft from anywhere
  else is copied, as before.
- **First placement wins, by key order,** now through a set of claimed
  bases per commit, replacing a per-draft flag: if the replaced draft is
  also placed elsewhere, whichever comes first in key order keeps the
  lineage.

Confirmed by the owner, 2026-12-13 (identity follows items, never
indexes; keyed cases go to `reconcile`): a container with no draft of the
one it replaces, an array of primitives rebuilt by spread
(`[...d.nums, 4]`), a `filter` that kept no row, or a fresh object
(`d.user = { name }`), is still a new node with a new view, so every
reader of that key reruns. Continuing the slot's lineage for any
same-kind container would cover those, but it would also follow an index
rather than an item (`[x, ...d.items]` would hand row 0's lineage to
`x`), so it waits for `reconcile` (store phase 3). Only the assigned container
continues; a plain container nested in it is cloned.

