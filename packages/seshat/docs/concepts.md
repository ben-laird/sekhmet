---
kind: explanation
---

# How seshat works

seshat makes a block of synchronous work all-or-nothing across any number of
resources, without knowing what those resources are. This page explains the
three ideas that make that work, the undo log, savepoints and commit hooks,
and why each is shaped the way it is.

## Participants register themselves

seshat never reaches into a resource. A resource that wants to take part
holds the context, and beside each write asks `current(context)` whether a
transaction is open. If one is, it registers how to undo the write; if
none is, it just writes. So code that isn't in a transaction pays nothing,
and the same resource works inside and outside one.

That's why there is no `tx` argument on every write (`map.set(k, v, { tx })`):
threading it through every API would reach into code that has no business
knowing about transactions. The body is handed `tx` for its own
registrations; everything else finds it through the context.

## The undo log

A transaction keeps a log of undo entries in the order they were
registered. On rollback it runs them **newest first**. That order is what
makes inverse operations compose: each entry sees exactly the state the
write after it was undone back to.

```ts
import { assertEquals } from "@std/assert";
import { Err } from "@sekhmet/enum/result";
import { transact, transactionContext } from "@sekhmet/seshat";

const context = transactionContext();
const shelf = ["a"];

transact({
	context,
	run: (tx) => {
		shelf.push("b");
		tx.onRollback(() => void shelf.pop());
		shelf.splice(0, 1); // remove "a"
		tx.onRollback(() => void shelf.unshift("a"));
		return Err("never mind");
	},
});

// unshift ran first, then pop: back to where it started
assertEquals(shelf, ["a"]);
```

An undo entry can be an inverse operation, as here, or the restore of a
snapshot taken before the write. A snapshot is just one entry, so the two
styles mix in one transaction. Inverse operations cost one entry per write;
a snapshot costs a copy, which is why seshat offers keyed participants.

An undo entry restores directly: it writes the old state back, and never
registers anything. While its undo log runs, a transaction stays on the
stack, marked as rolling back, so `current(context)` still finds it; but
any registration with it (`onRollback`, `onCommit`, `enlist`), or with any
handle on the context, and any `transact` on the context, panics with
`seshat/WriteDuringRollback`. The panic is collected like any other failing
entry, so it surfaces as one of the `seshat/RollbackFailed` failures. The
transaction is popped once every entry has run, so the transaction around
it, if any, is still the innermost and carries on. A participant that
restores through the same code path it writes through must check, or
restore underneath it.

### Keyed participants: one snapshot for many writes

A resource written a thousand times in one transaction shouldn't take a
thousand snapshots. `tx.enlist({ key, participant })` calls `participant`
only the first time a key enlists in a transaction; later enlists of the
same key do nothing. The factory takes the snapshot and returns a
`Participant`: a `rollback` that restores it, and optionally a `commit` that
announces the change, once.

```ts
import { assertEquals } from "@std/assert";
import { Err } from "@sekhmet/enum/result";
import { current, transact, transactionContext } from "@sekhmet/seshat";

const context = transactionContext();
const counter = { value: 0 };
let snapshots = 0;

/** Sets the counter, enlisting it (keyed by itself) beside the write. */
function set(value: number): void {
	current(context).inspect((tx) => {
		tx.enlist({
			key: counter,
			participant: () => {
				snapshots += 1;
				const before = counter.value;
				return {
					rollback: () => {
						counter.value = before;
					},
				};
			},
		});
	});
	counter.value = value;
}

transact({
	context,
	run: () => {
		for (let n = 1; n <= 1000; n++) {
			set(n);
		}
		return Err("abandoned");
	},
});

assertEquals(snapshots, 1);
assertEquals(counter.value, 0);
```

Keys are compared by identity, so the resource itself is usually its own
key.

## Savepoints

A `transact` on a context that already has a transaction open doesn't start
an independent transaction; it opens a **savepoint** inside the current one.
seshat flattens the nesting, so participants never see levels: they always
register with whatever `current(context)` returns, which is the innermost.

- **A savepoint that rolls back** runs only its own undo log and drops its
  own hooks. The body around it gets the `Err` back and decides what to do.
- **A savepoint that commits** hands its undo log and hooks up to its
  parent, appended in order. Its commit is provisional: if any enclosing
  transaction rolls back, the savepoint's writes are undone too.
- **Keyed participants at a commit:** the savepoint called each key's
  factory again, so it had its own snapshot for its own rollback. When it
  commits, the parent's participant wins any key they share (its snapshot is
  older, and still the right one to restore), and the savepoint's is
  dropped. A key only the savepoint had moves up to the parent.

Only the innermost transaction accepts registrations. Using an outer
transaction's handle while a savepoint is open is a bug, and panics with
`seshat/NotInnermost`: the write would land in the wrong log, and the
savepoint's rollback would miss it.

## When notifications fire

Commit hooks are how a resource tells the world it changed: a flush, an
event, a held message. seshat's guarantee is about **notifications, not
reads**:

- Reads inside a transaction see its tentative writes. There is one thread,
  so "outside" only ever means code on the same stack.
- No hook runs before the **outermost** transaction commits. A savepoint's
  commit only moves its hooks to its parent.
- Hooks run once each, in registration order, **after the stack is empty**.
  So `current(context)` is `None` inside a hook, and a write a hook makes is
  outside any transaction: it isn't undone by anything, and it notifies at
  once.
- A rollback drops the hooks it covers. No entry ever both rolls back and
  commits.
- **Settle hooks** (`tx.onSettle`) are the exception: they run whichever way
  the outermost transaction ends, after its commit hooks or its undo log,
  with the stack empty. A savepoint hands its settle hooks up when it rolls
  back as well as when it commits, and one may be registered while a
  transaction rolls back, so an undo entry can defer cleanup it can't do
  yet, such as releasing something whose loss no rollback can undo.

```ts
import { assert, assertEquals } from "@std/assert";
import { Ok } from "@sekhmet/enum/result";
import { current, transact, transactionContext } from "@sekhmet/seshat";

const context = transactionContext();
const heard: string[] = [];

transact({
	context,
	run: (outer) => {
		outer.onCommit(() => void heard.push("outer"));
		transact({
			context,
			run: (inner) => {
				inner.onCommit(() => {
					assert(current(context).isNone());
					heard.push("inner");
				});
				return Ok(undefined);
			},
		});
		// The savepoint committed, but nobody has heard anything yet
		assertEquals(heard, []);
		return Ok(undefined);
	},
});

assertEquals(heard, ["outer", "inner"]);
```

Observers that aren't participants, such as a plain callback a resource
calls directly, fire whenever the resource calls them; holding them back is
the participant's job.

## A participant in another package: atum

The adapter for a resource lives with the resource, so seshat never imports
it. `@sekhmet/atum`'s realm is one such participant, hosted in atum: given a
context (`realm({ panics, transactions })`), it finds the innermost open
transaction with `current(context)` beside each write, and uses every part
of the protocol:

- **One keyed participant for the realm**, enlisted first, whose commit hook
  runs atum's one flush of effects, and whose rollback drops the effects
  queued since.
- **A keyed snapshot per cell** it changes (a signal's value and version, a
  memo's cache and sources), so a thousand writes to one signal take one
  snapshot.
- **An undo-log entry per subscription** a tentative recompute opened,
  which closes it again: an inverse operation no snapshot could express.

Its undo entries restore directly, as a rollback requires. atum's
[how-to](https://github.com/ben-laird/sekhmet/blob/main/packages/atum/docs/transactions.md)
shows it from the user's side.

## Panics propagate

A panic in the body is a bug, not an outcome, so seshat doesn't turn it into
a value. It runs the undo log, then rethrows the very payload, untouched and
unreported. The body runs inside its caller's own call, so whoever called
`transact` is waiting and can see it; the panic boundary at the program's
edge reports it once. That is why `transact` returns a `Result`, not an
`Outcome`.

If an undo entry itself throws while rolling back, seshat still runs every
other entry, then panics with one `seshat/RollbackFailed` holding the
`RollbackReason` (`Aborted(err)` or `Panicked(payload)`) and each failure.
If commit hooks throw, the state stays committed, the rest run, and one
throw comes out unchanged (several as one `seshat/CommitHooksThrew`).

## Why there is no async body

A body that awaits would let its writes land after `transact` had already
committed or rolled back, so the type refuses one, and an untyped caller
that returns a promise gets the transaction rolled back and a
`seshat/AsyncBody` panic. Work that spans awaits is a saga, a later layer
with compensations instead of an undo log.
