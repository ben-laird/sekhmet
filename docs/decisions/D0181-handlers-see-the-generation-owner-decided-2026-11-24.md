---
id: D181
title: 'Handlers see the generation (owner decided, 2026-11-24)'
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
aliases: ["machine#14"]
---

# D181: Handlers see the generation (owner decided, 2026-11-24)

An `Arrival` carries `generation`, beside `state` and `event`: the
machine's generation while it holds that snapshot, the `fromGeneration` of
the transition an `Ok` makes. A handler that records where work started
(the breaker's era, [breaker decision 10](../design/breaker.md)) reads it there,
and the generation it moves the machine to is `generation + 1`, the
transition's `toGeneration`.

- **Why:** the breaker had to reason that the transition closing it was
  the one after its trial's, `admitted.generation + 1`, because its
  handlers couldn't see the generation. With it on the arrival, a handler
  closes at the generation it is handling at, and no client keeps a `+ 1`
  of its own.
- **Why `generation`, not `fromGeneration`:** an arrival names one
  snapshot, `state`, so its one generation is that snapshot's; there is no
  `to` side yet to tell it apart from.
- **Pinned** in `src/machine.test.ts` ("a handler sees the generation it
  handles at").

