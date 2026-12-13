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

Call seshat's `transact` on the realm's context, `world.transactions()`
(or on a context you made and gave the realm, as here): `Ok` commits and
flushes once, `Err` rolls back and is returned.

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

## Make an effect's writes all-or-nothing

An effect's runs aren't transactions: if a run writes one signal and then
panics, the write stays. To make a run's writes all-or-nothing, wrap them
in `transact` on `realm.transactions()`. A panic inside rolls them back,
then reaches the effect's boundary, which ends the effect `Panicked`.

```ts
import { effect, realm, root, signal } from "@sekhmet/atum";
import { Ok } from "@sekhmet/enum/result";
import { definePanicRuntime } from "@sekhmet/panic";
import { transact } from "@sekhmet/seshat";
import { assert, assertEquals } from "@std/assert";

const panics = definePanicRuntime();
panics.setHook(() => {}); // keep the panic report out of the output
const world = realm({ panics });
const ordered = signal({ realm: world, initial: 0 });
const stock = signal({ realm: world, initial: 3 });
const shipped = signal({ realm: world, initial: 0 });

const { value: fulfill } = root({
	realm: world,
	run: () => {
		return effect({
			realm: world,
			run: () => {
				const want = ordered.reader.get();
				transact({
					context: world.transactions(),
					run: () => {
						stock.writer.update((n) => n - want);
						shipped.writer.update((n) => n + want);
						if (stock.reader.peek() < 0) throw new Error("oversold");
						return Ok(undefined);
					},
				});
			},
		});
	},
});

ordered.writer.set(5); // more than the stock

assertEquals([stock.reader.peek(), shipped.reader.peek()], [3, 0]);
assert(fulfill.ended.poll().isReady()); // the effect ended Panicked
```

A throw is a panic: it ends the effect. For a failure the effect should
survive, return `Err` from the body instead; the writes roll back, and the
effect carries on.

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
