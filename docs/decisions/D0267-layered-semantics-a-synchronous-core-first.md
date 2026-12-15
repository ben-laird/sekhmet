---
id: D267
title: 'Layered semantics, a synchronous core first'
status: accepted
date: 2026-12-14
decision-makers: []
scope: seshat
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["seshat#1"]
---

# D267: Layered semantics, a synchronous core first

_Decided by the owner on 2026-12-12 (#345). Implemented 2026-12-12._

- **An atomic, in-memory core with rollback.** Writes are tentative until
  the outermost transaction commits; if the body returns `Err` or panics,
  every participant is restored and nobody hears anything.
- **Nested transactions are savepoints the framework flattens.**
  Participants never see levels (decision 4).
- **Batching is the degenerate case:** a transaction with nothing to undo,
  whose commit hooks are the batch's one flush.
- **Async sagas are a later layer,** a second function
  (`transactAsync({ context, panics, run })`, returning a
  `Vow<Outcome<Result<T, E>>>`), since it returns a different type. Not
  built; v1 sagas will require a hand-written `compensate` (owner,
  2026-12-12, OQ-7).

