---
id: D179
title: 'A covariant machine, an invariant writer'
status: accepted
date: 2026-11-21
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
aliases: ["machine#12"]
---

# D179: A covariant machine, an invariant writer

_Owner, 2026-11-21._ `Machine<out M>` is covariant, since it only reads: a
`Machine<Door>` is a `Machine<LooseDoor>` when `Door`'s refusal narrows
`LooseDoor`'s, and the reverse is rejected. `Writer<in out M>` stays
invariant, so widening the writer is rejected in both directions. This is
`Vow`'s split: a covariant reader and a resolver that keeps the original
type.

- **What it took:** the bundled `Spec` checks covariantly as is (its
  members are `readonly`, and `state()` returns a covariant snapshot). The
  one member that forced invariance was private: the machine held the
  engine, whose `Table` takes the spec in parameter position. The machine
  now holds read closures over the engine (`() => State<M>` and two
  booleans), so the spec appears only in output position. No cast.
- **Pinned** in `src/types.test.ts` ("a machine and its snapshots are
  covariant; its writer is invariant"), in both orders against cached
  variance; the examples widen a `Machine<Slot<string>>` to a
  `Machine<Slot<unknown>>` and still reject the writer.

