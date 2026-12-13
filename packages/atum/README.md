# @sekhmet/atum

> **Prototype.** Unpublished (`"publish": false`) while its design settles in
> [#342](https://github.com/ben-laird/sekhmet/issues/342). Phases 1 to 3 are
> built: the realm, signals, lazy memos, effects, `batch` and owners,
> dynamic dependencies, and writes take part in `@sekhmet/seshat` transactions
> ([#345](https://github.com/ben-laird/sekhmet/issues/345)).

Fine-grained reactivity, in the style of SolidJS, built from a graph of
[`@sekhmet/nun`](https://github.com/ben-laird/sekhmet/blob/main/packages/nun/README.md) nodes. In Egyptian myth Atum rises out of
Nun, the primordial waters, and orders the world: here nun stays the events
layer, carrying "something changed" marks along its edges, and atum keeps the
values, decides what to recompute, and runs exactly the side effects a change
needs.

- A **signal** holds a value you write. It comes in two halves, a
  **reader** and a **writer**, so who may read and who may write are
  handed out separately.
- A **memo** derives a value from what it reads. It is lazy: it computes
  nothing until read, caches the result, and recomputes only when a source
  changed.
- An **effect** runs a side effect, again whenever something it read
  changed: **once per change**, and never seeing half of one (an effect
  nested in another effect's run is the one exception; see "Not yet").
- A **realm** is one reactive world. It knows which computation is reading
  now, so `a.get()` subscribes with no module-level state.
- A **transaction** makes writes tentative: reads see them, effects wait,
  and a rollback puts every signal and memo back as if nothing happened.

## Example

The diamond: one signal feeds two memos, and an effect reads both. When the
signal changes, the effect runs once, and sees a consistent pair.

```ts
import { batch, effect, memo, realm, root, signal } from "@sekhmet/atum";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

const world = realm({ panics: definePanicRuntime() });
const s = signal({ realm: world, initial: 1 });
const a = memo({ realm: world, compute: () => s.reader.get() * 10 });
const b = memo({ realm: world, compute: () => s.reader.get() * 100 });

const pairs: string[] = [];
const { lifetime } = root({
	realm: world,
	run: () => {
		effect({
			realm: world,
			run: () => void pairs.push(`${a.get()},${b.get()}`),
		});
	},
});

s.writer.set(2);
batch({
	realm: world,
	run: () => {
		s.writer.set(3);
		s.writer.set(4);
	},
});
lifetime.end();
s.writer.set(5);

assertEquals(pairs, ["10,100", "20,200", "40,400"]);
```

The effect ran at once, then once for `s.writer.set(2)` (never `20,100`),
once for the whole batch, and not at all after its root ended.

## How it works

A write pushes a `void` **mark** down nun's edges, and reads **pull**
values back up:

1. `s.writer.set(2)` stores the value, ticks `s`'s version, and sends one
   mark on `s`'s nun channel. Its readers `a` and `b` become _Dirty_. Each forwards
   one mark, so the effect becomes _Check_ (once: a marked node forwards
   nothing) and is queued.
2. When the write returns (or its transaction commits), the realm **flushes**: the effect asks
   its sources, in the order it last read them, whether they changed. `a`
   recomputes to 20, a new version, so the effect runs, and reads `b`,
   which recomputes to 200 first.

An edge is exactly a nun subscription: tracking a read subscribes to the
cell's mark channel, and dropping the read closes it. Values never travel
through nun. The explanation
[How atum stays glitch-free on nun](./docs/glitch-freedom.md) walks through
it, and the tutorial [Your first reactive graph](./docs/first-reactive-graph.md)
builds one step by step.

## Transactions

atum's writes take part in
[`@sekhmet/seshat`](https://github.com/ben-laird/sekhmet/blob/main/packages/seshat/README.md)
transactions, and atum hosts its own adapter (seshat never imports atum). A
realm joins the transaction context passed as `realm({ transactions })`, or
a private one it makes. Inside a transaction:

- a write is tentative: reads see it at once, but effects wait for the
  outermost commit, which flushes once;
- an `Err` (from seshat's `transact`) or a throw (from `transact` or
  `batch`) rolls back: every signal's value and version, every memo's
  cache and sources, and the queue of waiting effects are put back exactly,
  and no effect runs for the change;
- a nested `transact` or `batch` on the same context is a savepoint whose
  abort undoes only its own writes.

`batch({ realm, run })` is a transaction on the realm's context that
returns its body's value and aborts only by throwing. To abort with an
`Err`, call seshat's `transact` on `world.transactions()`, the realm's
context; to roll back together with other participants, make the context
yourself and pass it to the realm. The how-to
[Undo a change with a transaction](./docs/transactions.md) shows each.

```ts
import { realm, signal } from "@sekhmet/atum";
import { Err } from "@sekhmet/enum/result";
import { definePanicRuntime } from "@sekhmet/panic";
import { transact, transactionContext } from "@sekhmet/seshat";
import { assertEquals } from "@std/assert";

const transactions = transactionContext();
const world = realm({ panics: definePanicRuntime(), transactions });
const a = signal({ realm: world, initial: 1 });
const b = signal({ realm: world, initial: 2 });

const out = transact({
	context: transactions,
	run: () => {
		a.writer.set(10);
		b.writer.set(20);
		return Err("too big"); // reads in here see 10 and 20
	},
});

assertEquals(out, Err("too big"));
assertEquals([a.reader.peek(), b.reader.peek()], [1, 2]);
```

## Ubiquitous language

The package's terms, from _realm_ and _mark_ to _color_ and _flush_, are
defined in its [glossary](./docs/glossary.md).

## API

| Export                                             | Does                                                                                                                                                                                                                                                                      |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `realm({ panics, scheduleFlush?, transactions? })` | a new reactive world; effect bodies run under `panics`; `scheduleFlush(flush)` defers each flush (synchronous when absent); its writes join the seshat `transactions` context, a private one when absent; `transactions()` returns it                                     |
| `signal({ realm, initial, equals?, label? })`      | a `SignalPair<T>`, `{ reader, writer }`: a `SignalReader<T>` (`get()` tracked, `peek()` untracked, `meta.node()` its cell's node in nun's event graph) and a `SignalWriter<T>` (`set(value)`, `update(step)`); an `equals` value (`Object.is` by default) changes nothing |
| `memo({ realm, compute, equals?, label? })`        | a lazy `SignalReader<T>`; `compute(previous)` gets an `Option` of its last value; a recompute to an equal value keeps the version, so its readers don't run; it subscribes to its sources only while something tracks it, and keeps its cache                             |
| `effect({ realm, run })`                           | an `Effect` owned by the owner now; `run({ onCleanup })` runs at once, then once per change; `lifetime()` disposes it; `ended` dispatches `Disposed()` or `Panicked(payload)`                                                                                             |
| `root({ realm, run })`                             | runs `run(lifetime)` untracked, as the owner of the effects it makes; returns `{ value, lifetime }`                                                                                                                                                                       |
| `batch({ realm, run })`                            | one transaction on the realm's context: writes mark at once, effects wait for the outermost commit; returns `run`'s value; a throw rolls the writes back and rethrows                                                                                                     |
| `untrack({ realm, read })`                         | reads that make no source of the computation running now                                                                                                                                                                                                                  |
| `EffectEnd` (`@sekhmet/atum/effect-end`, and mini) | how an effect ended: `Disposed()` or `Panicked(payload)`, structured like `Option`                                                                                                                                                                                        |

Misuse panics with an issue as the cause:

- `atum/WriteInMemo`: a memo's compute wrote a signal.
- `atum/CircularMemo`: a memo read itself while computing.
- `atum/Unowned`: an effect was made outside a `root` or an effect's run.
- `atum/RunawayFlush`: a flush ran 100 passes with effects still queued,
  as when an effect writes a signal it reads without converging.

## Not yet

Later phases of #342: `eagerMemo`, a memo that caches a panic, nested-owner
ordering, the bridges between streams and state (`hold`, `changes`), and a
benchmark. Until then:

- **Nested effects.** An effect made inside another effect's run, queued in
  the same pass as its parent, can run once before the parent's re-run
  disposes it, so it may see a change its parent would have stopped it
  seeing.
- **Cross-realm reads.** A computation that reads another realm's signal or
  memo doesn't track it, and nothing tells you: keep one graph in one
  realm.
- **A memo that throws** runs its compute again on the next read; one that
  throws while a reader checks it runs again when that reader reruns.

## Design record

The package's
[decision record](https://github.com/ben-laird/sekhmet/blob/main/docs/decisions/atum.md)
keeps the owner's decisions, the choices made while prototyping, and what is
deferred.

## License

MIT. See
[LICENSE.md](https://github.com/ben-laird/sekhmet/blob/main/packages/atum/LICENSE.md).
