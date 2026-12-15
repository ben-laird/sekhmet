---
id: D45
title: 'A rollback restores a memo exactly, even a panic that didn''t depend on it (owner, 2026-12-13)'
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
aliases: ["atum P33"]
---

# D45: A rollback restores a memo exactly, even a panic that didn't depend on it (owner, 2026-12-13)

Found in review (2026-12-13): a memo first read inside a `batch` computes
and caches its panic there; the rethrow aborts the batch, and the rollback
restores the memo's snapshot (P17), taken before the read: never
computed. So the next read computes again and reports a second, different
`Panic`, though the panic depended on nothing the transaction wrote. The
owner's decision (2026-12-13): keep the snapshot rule and document it. A
rollback restores every memo it touched exactly; a memo can't tell which
of its changes a rollback should keep without a per-change dependency
check, which is cost and a second rule. `tests/memo-panics.test.ts` pins
it ("a panic first computed inside an aborted batch is computed and
reported again").

