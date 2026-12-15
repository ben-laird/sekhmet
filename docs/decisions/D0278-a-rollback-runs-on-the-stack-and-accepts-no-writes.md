---
id: D278
title: 'A rollback runs on the stack, and accepts no writes'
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
aliases: ["seshat#12"]
---

# D278: A rollback runs on the stack, and accepts no writes

_Owner-confirmed on 2026-12-12 (#345, option (b) of review). Implemented
2026-12-12._

A rollback used to run after its transaction was popped, so an undo entry
that called `current(context)` found the parent (or nothing) and could
register with it: a savepoint's restore would land in the outer undo log,
or an outermost one would write outside any transaction and notify at once.
Now a rollback runs while its transaction is still on the stack, marked as
rolling back, and it is popped once every entry has run, even when entries
threw. During that time `current(context)` returns the rolling-back
transaction, and any registration on the context (`onRollback`,
`onCommit`, `enlist`, through `current` or a kept handle) or a nested
`transact` on it panics with `seshat/WriteDuringRollback`, whose value is
`{ operation, depth }` (`depth` is the transaction rolling back). An undo
entry restores directly and never registers. The panic is thrown inside the
entry, so it is collected with the other failures and surfaces in the
`seshat/RollbackFailed` panic. Commit hooks are unchanged: they run after
the stack is empty.

The options were (a) keep popping first and document it, (b) this, and (c)
let entries register with the parent. (b) makes a misplaced restore a loud
bug instead of a silent write to the wrong log.

