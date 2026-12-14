---
kind: reference
---

# Glossary

The terms of `@sekhmet/seshat`'s ubiquitous language, each named the way the
code names it. Terms Sekhmet's packages share, such as
[`Result`](../../../docs/glossary.md#result),
[`Option`](../../../docs/glossary.md#option),
[`Panic`](../../../docs/glossary.md#panic) and
[issues](../../../docs/glossary.md#issue), live in the
[root glossary](../../../docs/glossary.md) and aren't redefined here.

## Transactions

- **Transaction** (`Transaction`): one run of a body inside `transact`, and
  the handle the body and its participants register with. It is open while
  its body runs, and settled once `transact` returns or throws.
- **Context** (`TransactionContext`, `transactionContext()`): the value
  that holds a stack of open transactions. Participants that share one
  commit and roll back together; there is no global one.
- **Current transaction** (`current(context)`): the innermost open
  transaction on a context, as an `Option`. A participant that holds the
  context looks it up beside each write.
- **Body** (`run`): the work a transaction runs. It returns `Ok` to commit or
  `Err` to roll back; a throw rolls back and propagates.
- **Depth** (`tx.depth()`): how many transactions enclose this one on its
  context: `0` for the outermost.

## Participants

- **Participant**: any resource that takes part in a transaction by
  registering with it. seshat never reaches into a resource; the resource
  registers itself.
- **Undo log** (`tx.onRollback(undo)`): the entries a transaction runs, newest
  first, when it rolls back. Each entry puts back what one write changed: an
  inverse operation, or the restore of a snapshot.
- **Commit hook** (`tx.onCommit(publish)`): a notification held until the
  outermost transaction commits, then run in registration order, once the
  stack is empty. A rollback drops it.
- **Keyed participant** (`tx.enlist({ key, participant })`, `Enlistment`,
  `Participant`): a participant that registers once per transaction,
  however many writes it sees. The first `enlist` of a key calls the
  factory, which takes a snapshot and returns a `Participant`: a
  `rollback` that restores it (one undo-log entry) and an optional
  `commit` that announces the change (one commit hook). Later enlists of
  the key in the same transaction do nothing.
- **Settle hook** (`tx.onSettle(settle)`): cleanup held until the
  outermost transaction settles, committed or rolled back, then run in
  registration order once the stack is empty (after the commit hooks, or
  after the undo log). A savepoint's move to its parent either way, and one
  may be registered while a transaction rolls back.
- **Adapter**: the code that makes a resource a participant. It lives with
  the resource, in the package that owns it, so seshat imports none: atum's
  realm hosts its own (`realm({ transactions })`).
- **Snapshot**: what a keyed participant saves when it enlists, so its
  `rollback` can put the resource back in one step. A snapshot is one
  undo-log entry, so the undo-log and snapshot styles mix freely.

## Settling

- **Commit**: the body returned `Ok`. An outermost transaction runs its
  commit hooks; a savepoint hands its undo log and hooks to its parent.
- **Rollback**: the body returned `Err` or threw. The transaction runs its
  undo log in reverse and drops its commit hooks.
- **Outermost transaction**: the one opened with no other open on its
  context. Only its commit makes anything permanent, and fires the hooks.
- **Savepoint**: a transaction opened inside another on the same context.
  Its rollback undoes only what it registered; its commit is provisional
  until the outermost commits, and hands its undo log and commit hooks to
  its parent. A keyed participant for a key the parent already has is
  dropped then (the parent's snapshot is older); every other entry moves
  up, in order.
- **Settled**: a transaction whose `transact` has returned or thrown. Its
  handle accepts nothing more (`seshat/TransactionSettled`).
- **Rolling back**: a transaction whose undo log is running. It is still on
  the stack, so `current(context)` finds it, but it accepts nothing: a
  registration on the context, or a `transact` on it, panics
  (`seshat/WriteDuringRollback`), except a settle hook.
  `isRollingBack(context)` says whether one is. It is popped once every
  entry has run.
- **Innermost transaction**: the newest open transaction on a context, the
  only one that accepts registrations; an outer handle used while a
  savepoint is open panics (`seshat/NotInnermost`).

## Failures

- **Throwing settle hooks** (`seshat/SettleHooksThrew`,
  `SettleHooksThrewInfo`, `settleHooksThrewInfo`): two or more settle
  hooks threw, or any did while `transact` was already throwing. Its
  `thrown` holds each throw in run order, and `replaced` an `Option` of the
  throw it replaced.

- **Rollback reason** (`RollbackReason`, `@sekhmet/seshat/rollback-reason`):
  why a transaction rolled back. `Aborted(err)`: its body returned `Err`;
  `Panicked(payload)`: it threw, or returned a thenable or something that is
  not a `Result` (the payload is then the `seshat/AsyncBody` or
  `seshat/NotAResult` panic).
- **Failed rollback** (`seshat/RollbackFailed`, `RollbackFailedInfo`,
  `rollbackFailedInfo`): one or more undo-log entries threw. Every entry
  still ran; the panic's info holds the rollback reason and each failure, in
  the order the entries ran.
- **Throwing commit hooks** (`seshat/CommitHooksThrew`,
  `CommitHooksThrewInfo`, `commitHooksThrewInfo`): two or more hooks
  threw after a commit. The state stays committed and every hook still ran;
  a single throw comes out unchanged instead.
- **Async body** (`seshat/AsyncBody`): a body that returned a thenable. The
  transaction rolls back first, since writes after an `await` would land
  outside it.
- **Not a result** (`seshat/NotAResult`): a body that returned anything
  else that isn't a `Result`, which only untyped code can. The transaction
  rolls back first.
