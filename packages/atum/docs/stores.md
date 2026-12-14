---
kind: how-to
---

# Keep nested state in a store

A signal holding an object reruns every reader whenever any part of it
changes. A store holds the same tree of plain data, but reruns only what
read a field that changed: the row whose quantity went up, the list whose
length grew, the total that sums them.

## Read through the view

`store` returns a reader and a writer. `reader.get()` is the **view**, a
read-only Proxy over the tree. Inside a memo's compute or an effect's run,
each property read through it tracks just that field.

```ts
import { effect, realm, root, store } from "@sekhmet/atum";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

const world = realm({ panics: definePanicRuntime() });
const shop = store({
	realm: world,
	initial: { user: { name: "Ada" }, theme: "dark" },
});

const greetings: string[] = [];
root({
	realm: world,
	run: () => {
		effect({
			realm: world,
			run: () => void greetings.push(`Hi, ${shop.reader.get().user.name}`),
		});
	},
});

shop.writer.update((draft) => {
	draft.theme = "light"; // nothing read the theme
});
shop.writer.update((draft) => {
	draft.user.name = "Grace";
});

assertEquals(greetings, ["Hi, Ada", "Hi, Grace"]);
```

What counts as a read:

- a property, `view.user.name`, tracks that key;
- `in` tracks whether the key is there, even one that isn't yet: adding
  or removing it reruns the reader, and changing its value doesn't;
- listing keys (`Object.keys`, `for…in`, `Reflect.ownKeys`,
  `Object.getOwnPropertyDescriptors`) tracks the object's set of keys
  only, so a change of a value doesn't rerun it; on an array, listing and
  `length` track its length;
- spread, `Object.entries`, `Object.assign` and `JSON.stringify` read each
  value too, so they track each key as well as the set;
- `Object.getOwnPropertyDescriptor(view, key).value` is the snapshot's
  value, untracked (a node, not a view): read the property instead;
- array methods (`map`, `reduce`, `find`) read through the view, so they
  track each index and the length they touch;
- on an object, every key is tracked, even one named like a prototype's
  (`constructor`, `toString`), since an object may gain it; on an array, a
  prototype's key (`map`, `Symbol.iterator`) tracks nothing.

`get()` itself tracks nothing, and a read outside any computation makes
nothing at all.

## Hand out the snapshot

`reader.peek()` returns the **snapshot**: the tree as plain, frozen data,
untracked. It never changes, and an update shares every node it didn't
touch with the snapshot before it, so comparing two snapshots by identity
tells you what changed. Hand out the snapshot, not the view, to code
outside the reactive graph: `structuredClone`, a worker, a log.

A view is a Proxy over an empty shell, so `Deno.inspect`, `console.log`
and a debugger show the shell (`{}` or `[]`), not the data: log
`reader.peek()` instead.

A view is never `===` its node in the snapshot, and the view of a node is
the same object on every read, across edits, and when its row moves within
its list. So a memo returning a row's view, or an effect keyed by one, stays
put while the row moves.

## Change it through a draft

`writer.update(recipe)` hands the recipe a **draft**: mutate it as if it
were the value.

```ts
import { realm, store } from "@sekhmet/atum";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

const world = realm({ panics: definePanicRuntime() });
const todos = store({
	realm: world,
	initial: {
		list: [
			{ title: "write", done: false },
			{ title: "test", done: false },
		],
	},
});
const before = todos.reader.peek();

todos.writer.update((draft) => {
	const first = draft.list[0];
	if (first !== undefined) first.done = true;
	draft.list.push({ title: "ship", done: false });
	draft.list.sort((a, b) => Number(a.done) - Number(b.done));
});

assertEquals(
	todos.reader.peek().list.map((t) => t.title),
	["test", "ship", "write"],
);
assertEquals(before.list.length, 2, "the old snapshot never changes");
```

- **Copy-on-write.** The first write to a node copies it, shallowly, with
  its ancestors; everything else is shared.
- **One write.** When the recipe returns, the update commits as one change:
  each field whose value changed marks its readers, and the effects run
  once, after the whole update. Writing a field and writing it back marks
  nothing.
- **Clone on entry.** A value assigned into the draft is validated and
  cloned, so the store shares nothing with your objects.
- **Moves.** A row moved within its own list (a reorder, a `splice`) keeps
  its view, and so does the list rebuilt from its draft
  (`draft.items = draft.items.filter(…)`, `[...draft.items, row]`,
  `concat`): the rows it keeps, and the list itself, keep their views,
  and only the length's and the moved indices' readers rerun. A list
  built from none of its rows (`[...nums, 4]` over numbers, a `filter`
  that kept nothing) is a new list. One placed in another list, or a second time in the same one,
  is copied: its view there is a new object. "A second time" is by key
  order: when a row is placed twice, the place with the first key (the
  lower index) keeps its lineage, and the later one is the copy.
- **The recipe returns nothing**; its return value is ignored. A recipe
  that throws commits nothing.

## Undo an update with a transaction

An update is a write like any other: inside a `batch`, or a seshat
`transact` on the realm's context, it is tentative. Reads see it at once,
effects wait for the outermost commit, and a rollback puts back the
snapshot (the very same object), every view's data and every memo that
read it, running no effect. A savepoint that aborts undoes only its own
updates.

```ts
import { realm, store } from "@sekhmet/atum";
import { Err } from "@sekhmet/enum/result";
import { definePanicRuntime } from "@sekhmet/panic";
import { transact } from "@sekhmet/seshat";
import { assert } from "@std/assert";

const world = realm({ panics: definePanicRuntime() });
const cart = store({ realm: world, initial: { items: ["book"] } });
const before = cart.reader.peek();

transact({
	context: world.transactions(),
	run: () => {
		cart.writer.update((draft) => {
			draft.items.push("pen");
		});
		return Err("changed my mind");
	},
});

assert(cart.reader.peek() === before, "the rollback restores the snapshot");
```

An update made while a rollback runs, from an undo entry or a cleanup it
runs, panics with `seshat/WriteDuringRollback`, as a signal's write does.

## What a store holds

Primitives, plain objects and dense arrays, with own enumerable data
properties. Anything else panics with `atum/NotPlainData`, whose value
says where and what: `{ path: "$.cart.at", found: "a Map" }`. That covers
`Map`, `Set`, `Date`, class instances, functions, symbols, accessors, holes
in an array and cycles. Parse outside data with a schema first.

## What panics

- `atum/ReaderWrite`: a write through the view (`{ path }`). Write through
  the writer.
- `atum/DraftEscaped`: a draft kept and used after its recipe returned.
- `atum/AsyncRecipe`: a recipe that returns a thenable, such as an `async`
  one. Nothing commits, not even its writes before the first `await`.
  Await first, then update with what you awaited.
- `atum/NestedUpdate`: an update of the same store from inside its recipe.
  Make every change in the one draft.
- `atum/WriteInMemo`: an update inside a memo's compute, as for a signal.
