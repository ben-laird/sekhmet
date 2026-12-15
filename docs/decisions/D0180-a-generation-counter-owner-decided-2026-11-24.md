---
id: D180
title: 'A generation counter (owner decided, 2026-11-24)'
status: accepted
date: 2026-11-24
decision-makers: []
scope: machine
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["machine#13"]
---

# D180: A generation counter (owner decided, 2026-11-24)

`machine.generation(): number` counts the machine's transitions: `0` in its
initial state, one more for every transition, self-transitions included
(decision 4). A rejection or a panic leaves it as it was. A `Transition`
names both sides, `fromGeneration` and `toGeneration`, and
`toGeneration` is always `fromGeneration + 1`. Snapshots stay plain enums:
the generation is the machine's, read beside the snapshot, not carried in
it.

- **Why:** a client can record the generation when work starts and tell
  later whether, and how far, the machine has moved since, without a
  payload of its own. The breaker's era check is the first use
  ([breaker decision 10](../design/breaker.md)).
- **Why two fields, not one `generation`:** they pair with `from` and `to`,
  so a reader never has to ask which side a lone `generation` names; a
  client that admits work on a transition reads `toGeneration`, the
  generation it is now in, with no `+ 1` of its own.
- **Alternative:** the generation in the snapshot (a wrapper, or a field
  on each variant). Ruled out by the owner: snapshots stay plain enums.
- **Alternative:** a self-transition doesn't count. Ruled out by the owner:
  every transition counts, so a counter never depends on comparing
  snapshots (decision 4).
- **Pinned** in `src/machine.test.ts` ("every transition moves the
  generation by one; a rejection or panic doesn't", "a self-transition
  moves the generation too", "an async transition moves the generation
  when it settles").

