---
kind: how-to
---

# Undo a change with a transaction

atum's writes take part in
[`@sekhmet/seshat`](https://github.com/ben-laird/sekhmet/blob/main/packages/seshat/README.md)
transactions. Inside one, writes are tentative: reads see them at once, but
no effect runs until the outermost transaction commits. If it rolls back,
every signal and memo is put back exactly, and no effect ever hears of the
change.

## Throw to roll back a batch

`batch` is a transaction on the realm's own context. If its body throws,
its writes are rolled back and the throw reaches you.

```ts
import { batch, realm, signal } from "@sekhmet/atum";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals, assertThrows } from "@std/assert";

const world = realm({ panics: definePanicRuntime() });
const stock = signal({ realm: world, initial: 3 });

assertThrows(() => {
	batch({
		realm: world,
		run: () => {
			stock.writer.update((n) => n - 5);
			if (stock.reader.get() < 0) throw new Error("out of stock");
		},
	});
});
assertEquals(stock.reader.peek(), 3);
```

A throw is for a broken invariant. For an expected failure, return `Err`
from a `transact`, as below.

## Return `Err` to roll back

Make the context yourself and give it to the realm. Then `transact` on it:
`Ok` commits and flushes once, `Err` rolls back and is returned.

```ts
import { effect, realm, root, signal } from "@sekhmet/atum";
import { Err, Ok } from "@sekhmet/enum/result";
import { definePanicRuntime } from "@sekhmet/panic";
import { transact, transactionContext } from "@sekhmet/seshat";
import { assertEquals } from "@std/assert";

const transactions = transactionContext();
const world = realm({ panics: definePanicRuntime(), transactions });
const balance = signal({ realm: world, initial: 10 });
const shown: number[] = [];
root({
	realm: world,
	run: () => {
		effect({ realm: world, run: () => void shown.push(balance.reader.get()) });
	},
});

const out = transact({
	context: transactions,
	run: () => {
		balance.writer.update((n) => n - 25);
		return balance.reader.get() < 0 ? Err("insufficient funds") : Ok(undefined);
	},
});

assertEquals(out, Err("insufficient funds"));
assertEquals(balance.reader.peek(), 10);
assertEquals(shown, [10]); // the effect never saw -15
```

A `transact` (or a `batch`) inside another one on the same context is a
savepoint: its `Err` undoes only its own writes, and the outer one carries
on.

## Roll back with other resources

Share one context among everything that should commit and roll back
together: two realms, or a realm and a `Map` with an undo log. A rollback
puts them all back.

```ts
import { realm, signal } from "@sekhmet/atum";
import { Err } from "@sekhmet/enum/result";
import { definePanicRuntime } from "@sekhmet/panic";
import { transact, transactionContext } from "@sekhmet/seshat";
import { assertEquals } from "@std/assert";

const transactions = transactionContext();
const world = realm({ panics: definePanicRuntime(), transactions });
const count = signal({ realm: world, initial: 0 });
const names = new Map<string, number>();

transact({
	context: transactions,
	run: (tx) => {
		count.writer.set(1);
		names.set("ada", 1);
		tx.onRollback(() => names.delete("ada"));
		return Err("abort");
	},
});

assertEquals(count.reader.peek(), 0);
assertEquals(names.size, 0);
```

## What a rollback does and doesn't undo

- **Undone:** every signal's value, every memo's cache and the sources it
  read, which effects were waiting to run, and the subscriptions a
  tentative recompute opened.
- **Not undone:** an effect made inside the transaction already ran once,
  on the tentative values (an effect's first run is immediate); the
  rollback disposes it, running its cleanups. An effect disposed inside a
  transaction stays disposed.
- **Write in an undo entry and it panics** with `seshat/WriteDuringRollback`:
  a rollback restores, it never writes through a signal.
