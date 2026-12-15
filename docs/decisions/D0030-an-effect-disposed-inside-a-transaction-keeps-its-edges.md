---
id: D30
title: An effect disposed inside a transaction keeps its edges until the outermost settles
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
aliases: ["atum P20"]
---

# D30: An effect disposed inside a transaction keeps its edges until the outermost settles

Revised by owner decision (2026-12-13): seshat gained settle hooks for it.

Disposal isn't transactional: a lifetime that ended stays ended. Closing
the effect's edges at once would let its sources' memos detach, and a
rollback would then restore memos that think they are attached with
closed subscriptions. So the effect stops hearing marks at once, and its
edges close in a seshat settle hook (`tx.onSettle`, seshat decision 14),
once the outermost transaction commits or rolls back. A savepoint passes
its settle hooks up even when it rolls back, so the edges never linger
and observer counts never stay inflated (revised 2026-12-13: as first
built, a savepoint's rollback whose parent had no realm entry left them
for the realm's next write).

