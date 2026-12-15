---
id: D27
title: 'atum is a seshat participant, and `batch` is a transaction'
status: accepted
date: 2026-12-12
decision-makers: []
scope: atum
issues: []
changes: []
resolves: []
supersedes: [D24]
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["atum P17"]
---

# D27: atum is a seshat participant, and `batch` is a transaction

Owner-confirmed (2026-12-13).

`realm({ panics, scheduleFlush?, transactions? })` takes a seshat
`TransactionContext`, or makes a private one. `src/transaction.ts` is the
adapter; under an open transaction on the context:

- **The realm enlists first**, keyed by its state, at its first change in
  each transaction, so its rollback runs after every other atum undo entry
  of that transaction. Its snapshot is the length of the queue and of the
  deferred closes; its rollback trims both back (not clears them: a
  savepoint's abort must keep what the outer transaction queued), and its
  commit runs the deferred closes, then the one flush.
- **A write enlists its cell** with `{ value, version }`.
- **A memo enlists before it changes,** when marked or when a read is about
  to refresh it, not only when it recomputes, with its cache, version,
  color, `forwarded` flag, `validatedAt`, attachment, and each source's
  edge, version and subscription. Restoring the color and flag too means
  a rollback leaves no memo marked for a change that never happened.
  (Fixed 2026-12-13: as first built, the mark handler set the color and
  `forwarded` without enlisting, so after a rollback the memo stayed
  forwarded and its effect never heard a change again.)
- **A marked effect enlists** its color and queued flag.
- **A subscription opened** gets an undo entry that closes it; **one
  closed** waits in the realm's deferred closes for the commit, so a
  rollback finds it still open. Observer counts never drop inside a
  transaction, so a memo never detaches in one.

A write outside any transaction applies and flushes at once, as before:
there is no implicit transaction per write, so a plain `set` pays nothing
for rollback. `batch({ realm, run })` is
`transact({ context, run: () => Ok(run()) })`: it returns its body's value,
and a throw rolls its writes back and rethrows (superseding P14). It
stays as sugar, a transaction that aborts only by throwing; a `Result`
abort is seshat's `transact` on a context the caller made and passed to
the realm. Inside another transaction on the same context, a `batch` is a
savepoint: its throw undoes only its writes, and the outer body may catch
it and commit. atum's own batch depth is gone.

