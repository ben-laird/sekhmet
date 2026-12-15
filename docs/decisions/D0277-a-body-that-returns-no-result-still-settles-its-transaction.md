---
id: D277
title: A body that returns no `Result` still settles its transaction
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
aliases: ["seshat#11"]
---

# D277: A body that returns no `Result` still settles its transaction

_Found by review on 2026-12-12 (#345). Implemented 2026-12-12._

A body that returned something other than a `Result` (only untyped code
can: `undefined`, a number, an object whose `then` getter throws) made
`Result.fromMini` or the thenable check throw after the transaction was
popped, with no rollback and no hand-up, so a savepoint's undo entries were
lost for good. Now everything that reads the return runs inside one guard:
a thenable is refused with `seshat/AsyncBody`, and anything that fails to
read as a `Result` with `seshat/NotAResult` (its value holds what was
returned and what reading it threw). Either way the transaction rolls back
first, carrying the panic as its `Panicked` reason, then throws it. A
refused thenable is left alone: if it rejects later, the rejection is the
caller's.

