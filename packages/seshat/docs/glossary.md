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

## Settling

- **Commit**: the body returned `Ok`. An outermost transaction runs its
  commit hooks; a savepoint hands its undo log and hooks to its parent.
- **Rollback**: the body returned `Err` or threw. The transaction runs its
  undo log in reverse and drops its commit hooks.
- **Outermost transaction**: the one opened with no other open on its
  context. Only its commit makes anything permanent, and fires the hooks.
- **Savepoint**: a transaction opened inside another on the same context.
  Its rollback undoes only what it registered; its commit is provisional
  until the outermost commits.
