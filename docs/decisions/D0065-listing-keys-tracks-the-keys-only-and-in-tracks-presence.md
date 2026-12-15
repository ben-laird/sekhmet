---
id: D65
title: 'Listing keys tracks the keys only, and `in` tracks presence only (owner, 2026-12-13)'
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
aliases: ["atum S20"]
---

# D65: Listing keys tracks the keys only, and `in` tracks presence only (owner, 2026-12-13)

As first built, the `getOwnPropertyDescriptor` trap tracked the key's
value cell, and made the child's record and view, because `Object.keys`
and `for…in` ask it for each key's enumerability; so a reader listing
keys reran on any value's change. And `in` tracked the value cell, so it
reran when a value changed though its answer can't. The owner's
decision:

- **The descriptor trap tracks the keys cell** (an array's `length`
  cell), makes no child record or view, and its `value` is the
  snapshot's own value, untracked. So `Object.keys`, `for…in`,
  `Reflect.ownKeys` and `Object.getOwnPropertyDescriptors` rerun only
  when keys change. Spread, `Object.entries`, `JSON.stringify` and
  `Object.assign` still `[[Get]]` each value, so they track each key.
  A direct `Object.getOwnPropertyDescriptor(view, key).value` is
  untracked, as documented in the guide.
- **`in` tracks a presence cell** per (lineage, key), in its own map on
  the record beside the value cells. A commit writes it only when the
  key's own presence differs between the base and next node, and it is
  kept, enlisted and labeled as a value cell is (`{in}` after the path).
  On an object, `in` for a prototype-named key (`constructor`) tracks its
  own presence too, so adding the own key reruns it even though the
  answer stays `true`.

