# @sekhmet/seshat

> **Prototype.** Unpublished (`"publish": false`) while its design settles in
> [#345](https://github.com/ben-laird/sekhmet/issues/345).

Synchronous, in-memory transactions that any resource can take part in.
Named for Seshat, the Egyptian goddess of writing and record-keeping: the
keeper of the ledger, which here is the undo log.

A body runs inside `transact`. Each resource it writes to registers two
things with the open transaction: an **undo-log entry** beside each write
(how to put it back), and a **commit hook** for each notification it would
send (a flush, an event). When the body returns `Ok`, the transaction
commits and the hooks fire; when it returns `Err` or panics, the undo log
runs in reverse, and nobody hears anything.

```ts
import { assertEquals } from "@std/assert";
import { Err, Ok } from "@sekhmet/enum/result";
import { current, transact, transactionContext } from "@sekhmet/seshat";

const context = transactionContext();
const stock = new Map([["apples", 3]]);
const notified: string[] = [];

/** Takes `count` apples, joining the open transaction if there is one. */
function take(count: number): void {
	const before = stock.get("apples") ?? 0;
	stock.set("apples", before - count);
	current(context).inspect((tx) => {
		tx.onRollback(() => stock.set("apples", before));
		tx.onCommit(() => notified.push(`took ${count}`));
	});
}

const order = transact({
	context,
	run: () => {
		take(2);
		take(2);
		// Reads see the tentative writes: 3 - 2 - 2
		return (stock.get("apples") ?? 0) < 0 ? Err("out of apples") : Ok("packed");
	},
});

assertEquals(order, Err("out of apples"));
assertEquals(stock.get("apples"), 3); // both takes were undone
assertEquals(notified, []); // and nobody heard about them
```

## What it promises

- **`Ok` commits.** `transact` returns the `Ok`, and the commit hooks run in
  registration order once the outermost transaction has committed and the
  stack is empty, so a write in a hook is outside any transaction.
- **`Err` rolls back.** The undo log runs newest entry first, the commit
  hooks are dropped, and `transact` returns the `Err`.
- **A panic rolls back and propagates.** The same payload is rethrown,
  untouched. seshat takes no panic boundary and reports nothing: whoever
  catches it reports it.
- **Nested transactions are savepoints.** A `transact` on a context that
  already has one open undoes only its own writes on `Err`; on `Ok` it hands
  them to the transaction around it, so an outer rollback undoes them too.
- **A keyed participant snapshots once.** `tx.enlist({ key, participant })`
  calls its factory the first time a key enlists in a transaction, so a
  resource written a thousand times takes one snapshot, and announces once.
- **A settle hook runs either way.** `tx.onSettle(hook)` runs once the
  outermost transaction has settled, committed or rolled back, after its
  commit hooks, with the stack empty; a savepoint's settle hooks move to its
  parent even when it rolls back. It is cleanup that holds whichever way the
  transaction ends, and the one registration allowed while a transaction
  rolls back. `isRollingBack(context)` says whether one is.

## When participants fail

- **Settle hooks throw:** the rest still run. With nothing else thrown, one
  throw is rethrown unchanged and several become one
  `seshat/SettleHooksThrew`; if `transact` was already throwing, any settle
  hook's throw becomes a `seshat/SettleHooksThrew` that keeps, as
  `replaced`, the throw it replaced (`settleHooksThrewInfo` reads its info).

- **An undo-log entry throws:** the rest still run, then `transact` panics
  with one `seshat/RollbackFailed`, whose info holds why it was rolling back
  (a `RollbackReason`: `Aborted(err)` or `Panicked(payload)`) and every
  failure in run order. `rollbackFailedInfo` reads that info as an `Option`.
- **A commit hook throws:** the state stays committed and the other hooks
  still run; one throw comes out unchanged, several as one
  `seshat/CommitHooksThrew` (`commitHooksThrewInfo` reads its info).
- **Misuse panics:** a body that returns a promise (`seshat/AsyncBody`) or
  anything else but a `Result` (`seshat/NotAResult`), each after rolling
  back, a handle used after its transaction settled
  (`seshat/TransactionSettled`), an outer handle used while a savepoint is
  open (`seshat/NotInnermost`), and a registration or a `transact` from an
  undo entry while a rollback runs (`seshat/WriteDuringRollback`, reported
  among the `RollbackFailed` failures).

## Where a transaction lives

A `TransactionContext` holds the stack of open transactions. It is a value,
not a global: make one with `transactionContext()` and hand it to every
participant that should commit and roll back together. A participant finds
the innermost open transaction with `current(context)`, and the body is
handed it as `tx`.

## Participants in other packages

seshat imports no resource it can roll back. Packages above it host their
own adapters and depend on seshat, never the reverse. The first is
[`@sekhmet/atum`](https://github.com/ben-laird/sekhmet/blob/main/packages/atum/README.md)
(a prototype): give a realm your context, `realm({ panics, transactions })`,
and its signals and memos roll back with everything else on the context,
its effects running once, at the outermost commit.

## Learn more

- [Your first transaction](./docs/getting-started.md), a tutorial: a cart
  whose changes are all-or-nothing.
- [How seshat works](./docs/concepts.md): the undo log, savepoints, keyed
  participants, and exactly when notifications fire.
- The scenarios in [`tests/`](./tests/): a ledger with an undo log,
  savepoints and snapshots, and the failure policy.
- [Glossary](./docs/glossary.md): the terms seshat's code uses; the terms
  Sekhmet's packages share are in the [root glossary](../../docs/glossary.md).

## Design record

The design, the owner's decisions and the choices still open are in the
[decision record](https://github.com/ben-laird/sekhmet/blob/main/docs/decisions/seshat.md).

## License

MIT. See
[LICENSE.md](https://github.com/ben-laird/sekhmet/blob/main/packages/seshat/LICENSE.md).
