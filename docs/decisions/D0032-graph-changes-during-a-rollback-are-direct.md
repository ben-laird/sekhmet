---
id: D32
title: Graph changes during a rollback are direct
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
aliases: ["atum P22"]
---

# D32: Graph changes during a rollback are direct

Revised by owner decision (2026-12-13): seshat gained `isRollingBack`.

While any transaction on the realm's context rolls back
(`isRollingBack(context)`, seshat decision 14), closing an edge or
refreshing a memo is direct, never registered, as seshat decision 12
requires; detaching an effect a rollback disposed waits for a settle hook,
the one registration a rollback allows. Revised 2026-12-13: as first
built, the realm kept its own `restoring` flag, set only around atum's own
undo entries. A write during a rollback still goes to seshat and panics
with `seshat/WriteDuringRollback`, as from a user's undo entry or an
effect's cleanup run by such a disposal.

