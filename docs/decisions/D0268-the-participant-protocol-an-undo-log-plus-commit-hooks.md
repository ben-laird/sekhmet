---
id: D268
title: 'The participant protocol: an undo log plus commit hooks'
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
aliases: ["seshat#2"]
---

# D268: The participant protocol: an undo log plus commit hooks

_Decided by the owner on 2026-12-12 (#345). Implemented 2026-12-12._

A participant registers with the innermost open transaction:

- `tx.onRollback(undo)`: one undo-log entry, an inverse operation or the
  restore of a snapshot.
- `tx.onCommit(publish)`: a deferred notification (a flush, a held send).
- `tx.enlist({ key, participant })`: a keyed `Participant`
  (`{ rollback, commit? }`) whose factory runs once per key per savepoint
  level, so a thousand writes to one resource take one snapshot.

The guarantees, each pinned by a test:

- **Undo-log entries** run at most once, in reverse registration order, only
  if their transaction (or one that encloses it) rolls back, and all of them
  run even if one throws (decision 6).
- **Commit hooks** run at most once, in registration order, only after the
  outermost transaction commits and the stack has been popped, so a write in
  a hook is outside any transaction.
- **No entry gets both.** A rollback drops the hooks; a commit drops the log.
- **Registrations go to the innermost transaction only.** An outer handle
  used while a savepoint is open panics (`seshat/NotInnermost`), and so
  does a settled one (`seshat/TransactionSettled`).

Undo logs cost O(writes); a snapshot is one undo entry, so both styles mix.
**Rejected:** snapshot-only (O(size) for collections, and it can't express
an inverse operation such as closing a subscription a tentative recompute
opened); two-phase prepare/commit/abort (voting is for distributed or
durable resources; in memory a check belongs in the body, returning `Err`).
**No `onPrepare` in v1** (owner, 2026-12-12, OQ-1).

