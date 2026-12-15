---
id: D28
title: Only an effect's first run joins a transaction; later runs don't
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
aliases: ["atum P18"]
---

# D28: Only an effect's first run joins a transaction; later runs don't

Owner-confirmed (2026-12-13). For a run whose writes must be all or
nothing, the effect wraps them in `transact` on `realm.transactions()`
(added for this), so a panic rolls them back, then ends the effect; the
transactions guide shows it.

Inside an open transaction, P5's first run is part of it: its writes are
tentative and flush at the outermost commit. Outside any transaction, it
is a **hold** (`hold` in `src/transaction.ts`, a counter the flush waits
on), not a transaction of its own (revised 2026-12-13, and the hold
confirmed by the owner the same day). As first built it
was always a seshat `transact`, so every `effect(...)` at top level paid
a level, an undo entry per subscription and a snapshot per memo it read,
for nothing: outside a transaction nothing can roll back, and the run
needs only its writes to flush once, when `effect` returns, which a hold
gives. A body that panics is caught by the effect's boundary, so its
writes stay, as they do for a run at a flush. Runs at a flush are not transactions: each re-run of a parent
disposes the effects its last run made, and disposal can't be undone
(P20), and every memo a run refreshed would pay a snapshot. Making every
run a transaction, so a panicking run's writes roll back, is the
alternative.

