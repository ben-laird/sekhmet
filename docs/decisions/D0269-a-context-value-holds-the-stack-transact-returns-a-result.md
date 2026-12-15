---
id: D269
title: A context value holds the stack; `transact` returns a `Result`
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
aliases: ["seshat#3"]
---

# D269: A context value holds the stack; `transact` returns a `Result`

_Decided by the owner on 2026-12-12 (#345, OQ-2). Implemented 2026-12-12._

- **No module-level state.** `transactionContext()` makes a
  `TransactionContext`, a value shared by the participants that should
  commit and roll back together, as atum's realm holds its tracking stack.
  `current(context)` finds the innermost open transaction as a main
  `Option<Transaction>`; the body is handed it as `tx`. seshat's source is
  in the readiness module-state check's stateless roots.
- **`transact({ context, run })` returns a main `Result<T, E>`:** `Ok`
  commits, `Err` rolls back and is returned. `run` takes the mini `Result`
  as its return type, so a body may return either form.
- **A panic rolls back and is rethrown untouched.** seshat takes no panic
  boundary: its body runs inside its caller's own call, so the panic
  propagates (`.claude/skills/patterns/reference.md`, "Panics", rule 1). Catching, undoing
  and rethrowing the same payload still propagates, and seshat reports
  nothing. Only the saga layer, which runs off the caller's stack, will take
  `panics`.
- **A thenable from `run` rolls back and panics with `seshat/AsyncBody`:**
  writes after an `await` would land outside the transaction. The type
  already refuses an async body; the check catches untyped callers.

**Rejected:** passing `tx` to every write (`s.set(v, { tx })`), which reaches
into every API; returning `Outcome<Result<T, E>>` from the sync core, a catch
with no waiting caller.

