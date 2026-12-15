---
id: D29
title: 'An effect made inside a transaction runs at once, and a rollback disposes it'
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
aliases: ["atum P19"]
---

# D29: An effect made inside a transaction runs at once, and a rollback disposes it

Owner-confirmed (2026-12-13).

It keeps P5: the first run happens before `effect` returns, so it sees the
transaction's tentative values, like any read in the body, and its side
effects can't be undone. A rollback of the transaction that made it ends
its lifetime, running its cleanups, since that transaction never happened.
The alternative was to defer its first run to the commit, which changes P5
inside every `batch`.

