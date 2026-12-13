---
kind: tutorial
---

# Your first transaction

In this tutorial you make a shopping cart whose changes are all-or-nothing:
adding an item either sticks, with one "cart changed" notification, or
leaves no trace. Along the way you meet the three things seshat gives you:
a **context**, the **undo log** and **commit hooks**.

Every block below runs on its own, so each repeats the setup it needs.

## 1. Make a context

A context holds the transactions that are open right now. It is an ordinary
value: make one, and hand it to everything that should take part.

```ts
import { assert } from "@std/assert";
import { current, transactionContext } from "@sekhmet/seshat";

const context = transactionContext();

// Nothing is open yet
assert(current(context).isNone());
```

## 2. Make a resource that takes part

A resource takes part by registering with the open transaction beside each
write. It registers two things: how to undo the write (an **undo-log
entry**), and what to announce if the transaction commits (a **commit
hook**). With no transaction open, it writes and announces at once.

```ts
import { assert } from "@std/assert";
import { current, transactionContext } from "@sekhmet/seshat";

const context = transactionContext();
const announced: string[] = [];

/** A cart whose additions join the open transaction on `context`. */
function cart(): {
	readonly add: (item: string) => void;
	readonly items: () => readonly string[];
} {
	const items: string[] = [];
	return {
		add: (item) => {
			items.push(item);
			const open = current(context);
			if (open.isNone()) {
				announced.push("cart changed");
				return;
			}
			open.inspect((tx) => {
				tx.onRollback(() => void items.pop());
				tx.onCommit(() => void announced.push("cart changed"));
			});
		},
		items: () => items,
	};
}

const shopping = cart();
shopping.add("tea");

assert(shopping.items().includes("tea"));
```

The undo-log entry is an _inverse operation_: `push` is undone by `pop`.
seshat runs the entries newest first, so each one sees the state the write
after it left behind.

## 3. Commit with `Ok`

Run the work inside `transact`. Return `Ok` to keep it.

```ts
import { assertEquals } from "@std/assert";
import { Ok } from "@sekhmet/enum/result";
import { current, transact, transactionContext } from "@sekhmet/seshat";

const context = transactionContext();
const items: string[] = [];
const announced: string[] = [];

/** Adds `item`, registering its undo and its announcement. */
function add(item: string): void {
	items.push(item);
	current(context).inspect((tx) => {
		tx.onRollback(() => void items.pop());
		tx.onCommit(() => void announced.push(`added ${item}`));
	});
}

const result = transact({
	context,
	run: () => {
		add("tea");
		add("scones");
		// Inside the body you see your own writes, but nobody has heard yet
		assertEquals(items, ["tea", "scones"]);
		assertEquals(announced, []);
		return Ok(items.length);
	},
});

assertEquals(result, Ok(2));
assertEquals(announced, ["added tea", "added scones"]);
```

The hooks ran once `transact` committed, in the order they were registered.

## 4. Roll back with `Err`

Return `Err` when the work can't go ahead. seshat runs the undo log and
drops the hooks, and hands you back the `Err`.

```ts
import { assertEquals } from "@std/assert";
import { Err, Ok } from "@sekhmet/enum/result";
import { current, transact, transactionContext } from "@sekhmet/seshat";

const context = transactionContext();
const items: string[] = [];
const announced: string[] = [];

/** Adds `item`, registering its undo and its announcement. */
function add(item: string): void {
	items.push(item);
	current(context).inspect((tx) => {
		tx.onRollback(() => void items.pop());
		tx.onCommit(() => void announced.push(`added ${item}`));
	});
}

const LIMIT = 2;
const result = transact({
	context,
	run: () => {
		add("tea");
		add("scones");
		add("jam");
		return items.length > LIMIT ? Err("the cart is full") : Ok(items.length);
	},
});

assertEquals(result, Err("the cart is full"));
assertEquals(items, []); // all three additions were undone
assertEquals(announced, []); // and nobody heard about any of them
```

A panic in the body rolls back the same way, then comes out of `transact`
unchanged: seshat never catches it for good, so the panic boundary at your
program's edge reports it.

## 5. Nest a savepoint

A `transact` inside another is a savepoint. Its `Err` undoes only what it
did, and the body around it carries on.

```ts
import { assertEquals } from "@std/assert";
import { Err, Ok } from "@sekhmet/enum/result";
import { current, transact, transactionContext } from "@sekhmet/seshat";

const context = transactionContext();
const items: string[] = [];

/** Adds `item`, registering its undo. */
function add(item: string): void {
	items.push(item);
	current(context).inspect((tx) => tx.onRollback(() => void items.pop()));
}

transact({
	context,
	run: () => {
		add("tea");
		const extra = transact({
			context,
			run: () => {
				add("caviar");
				return Err("too dear");
			},
		});
		assertEquals(extra, Err("too dear"));
		return Ok(undefined);
	},
});

assertEquals(items, ["tea"]);
```

Had the outer body returned `Err` instead, it would have undone `tea` and
anything a committed savepoint added, too.

## Where next

- [How seshat works](./concepts.md) explains the undo log, savepoints,
  keyed participants and exactly when notifications fire.
- The [glossary](./glossary.md) defines each term.
