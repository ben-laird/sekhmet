---
id: D270
title: 'Nesting: savepoints, the parent''s keyed participant wins'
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
aliases: ["seshat#4"]
---

# D270: Nesting: savepoints, the parent's keyed participant wins

_Decided by the owner on 2026-12-12 (#345, OQ-8). Implemented 2026-12-12._

A nested `transact` on the same context is a savepoint with its own log.

- **Inner abort:** its log runs in reverse and its hooks are dropped; the
  body around it gets the `Err` and may carry on.
- **Inner commit:** its log and hooks append to the parent's, still in
  registration order, since only the innermost accepts registrations. For a
  keyed participant, the parent's wins if it has the key (its snapshot is
  older): the inner one's rollback and commit are both dropped. Otherwise
  the inner one moves up with its key, so a later `enlist` of that key in
  the parent does nothing. Unkeyed hooks append.
- **Outer abort:** undoes everything, committed savepoints included.

**Rejected:** a savepoint-aware protocol (`begin`/`release`/`rollbackTo` per
level, SQL-style): every participant would track levels for no gain.

