---
id: D33
title: A deferred flush that arrives inside a transaction joins it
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
aliases: ["atum P23"]
---

# D33: A deferred flush that arrives inside a transaction joins it

Owner-confirmed (2026-12-13), with the fix below.

With `scheduleFlush`, a flush that arrives while a transaction is open on
the realm's context enlists the realm in it and waits, so the commit
flushes. A rollback trims back to what was queued before the transaction
and, if anything is left, settles the realm again in a settle hook, once
the outermost transaction has settled, so the postponed work still flushes
(fixed 2026-12-13: as first built, a rollback kept the work but scheduled
nothing, so committed effects never ran).

