---
kind: reference
---

# Glossary

The terms of `@sekhmet/atum`'s ubiquitous language, each named the way the
code names it. Terms Sekhmet's packages share, such as
[`Enum`](../../../docs/glossary.md#enum), [`Option`](../../../docs/glossary.md#option),
[`Outcome`](../../../docs/glossary.md#outcome), [`Panic`](../../../docs/glossary.md#panic),
[panic boundaries](../../../docs/glossary.md#panic-boundary) and
[main and mini](../../../docs/glossary.md#main-and-mini), live in the
[root glossary](../../../docs/glossary.md) and aren't redefined here. nun's
own terms (_node_, _channel_, _subscription_, _edge_) are in
[nun's glossary](https://github.com/ben-laird/sekhmet/blob/main/packages/nun/docs/glossary.md). The
[decision record](https://github.com/ben-laird/sekhmet/blob/main/docs/decisions/atum.md)
says why each term is shaped the way it is.

## The world

- **Realm** (`Realm`, `realm({ panics, scheduleFlush?, transactions? })`):
  one reactive world. Every cell and effect belongs to the realm it was
  made with. The realm holds what Solid keeps in module globals: the
  computation reading now, the owner making effects now, and the queue of
  effects to flush, with the transaction context its writes join. So a
  read tracks with no module-level state.
- **Cell**: a signal or a memo; anything a computation can read. Its state
  is a plain record: a value (a memo's _cache_, its value or a _cached
  panic_), a _version_ and, for a memo, its sources and color.
- **Version**: a number a cell ticks each time its value changes. A
  computation remembers the version of each source it read; a different
  version later is how it knows the source changed.

## Cells

- **Signal** (`signal({ realm, initial, equals? })`, which returns a
  `SignalPair<T>`, `{ reader, writer }`): a cell you write. It is handed
  out as two halves, a _signal reader_ and a _signal writer_, as nun's
  `channel` hands out a sender and a receiver.
- **Signal reader** (`SignalReader<out T>`): the half that reads a cell,
  with `get` (tracked) and `peek` (untracked). A signal hands one out, and
  a memo is one. Covariant: a reader of cats is a reader of animals.
- **Signal writer** (`SignalWriter<in T, out P = T>`): the half that
  writes a signal, with `set(value)` and `update(step)`; `update` reads the
  current value untracked. Contravariant in what it accepts: a writer of
  animals writes cats. Its `P` is what `update`'s step sees, so a narrowed
  writer is a `SignalWriter<Cat, Animal>`.
- **Meta** (`meta`, `SignalMeta`): what a signal reader tells about its
  cell, never a way to act on it: `node()`, the cell's node in nun's event
  graph, a read-only handle. Each computation reading the cell now is one
  of its `listeners()`, and its `label` is the one given to `signal` or
  `memo`.
- **Memo** (`SignalReader<T>`, `memo({ realm, compute, equals? })`): a
  cell derived from what its `compute` reads. It is _lazy_.
- **Eager memo** (`SignalReader<T>`, `eagerMemo({ realm, compute,
  equals? })`): a memo kept _warm_: owned like an effect, it computes at
  once and at each flush after a change, read or not, and stays attached
  while its owner lives. Its owner's end makes it a lazy memo.
- **Cached panic**: what a memo whose compute threw keeps instead of a
  value: an `Outcome`'s `Panicked`, holding a `Panic` the realm's boundary
  reported once, when the compute threw. Every read, `peek` included,
  rethrows that very panic without recomputing, until a source changes.
  Entering it ticks the memo's version, so its readers rerun and meet it;
  a recompute to the very same panic keeps the version.
- **Lazy**: computing nothing until read, and listening only while read. A
  memo that something tracks is _attached_; when the last reader lets go it
  _detaches_ (closes its edges) but keeps its cache and the versions it saw,
  so its next read only _revalidates_; the next tracked read _attaches_ it
  again (its restart). Each reader's `meta.node().listeners()` counts it.
- **Equality cut-off** (`equals`, `Object.is` by default): a write of an
  equal value changes nothing, and a recompute to an equal value keeps the
  old version, so the change stops there.
- **`get` and `peek`**: `get()` reads a cell and, inside a computation,
  _tracks_ it, making it a source; `peek()` reads without tracking.
  `untrack({ realm, read })` makes a whole block of reads untracked.

## Propagation

- **Computation**: the reading side of a memo or an effect: the sources it
  read, in order, its color, and whether it is attached.
- **Source**: a cell a computation read on its last run.
- **Mark**: a `void` message on a cell's nun channel saying "I may have
  changed". Values never travel through nun; marks do.
- **Edge**: a computation's nun subscription to a source's mark channel.
  Tracking a read adds one, dropping a read closes it.
- **Color** (`Clean`, `Check`, `Dirty`): what a computation knows about
  its sources. A mark from a signal makes it `Dirty` (it must recompute); a
  mark from a memo makes it `Check` (it must ask that memo first). Marking
  only moves a color up; a marked memo forwards one mark, then nothing
  until a read refreshes it, and a marked effect queues once until it runs.
- **Push and pull**: a write _pushes_ marks down the edges; a read _pulls_,
  asking each source in the order it was last read whether its version
  moved on, and recomputing only if one did.
- **Glitch**: the reactive literature's term for a computation seeing some
  of a change but not all of it, like the pair `20,100` when `s` went from
  1 to 2. It names a property of combined state, not a bug. atum has none: an effect
  runs only after every mark has landed, and pulls what it reads.

## Effects and owners

- **Effect** (`Effect`, `effect({ realm, run })`): a side effect that runs
  at once, then once per change of what it read. Its body is synchronous:
  one that returns a thenable ends the effect `Panicked` with
  `atum/AsyncEffect`.
- **Run** (`EffectRun`): one execution of an effect's body, handed
  `onCleanup`. Each run gets its own lifetime, which the next run ends first.
- **Owner**: the lifetime that owns an effect (or an eager memo) made now:
  a `root`'s, or the run of the effect it was made in. Ending an owner disposes what it owns.
  An effect or eager memo made with no owner is a panic (`atum/Unowned`).
- **Owners first**: the flush's order. Before an effect runs, every queued
  effect that owns it runs, outermost first, whether queued in the same
  pass or marked by an effect earlier in that pass, so a child's own run
  never comes before the re-run that replaces (and disposes) it.
- **Root** (`root({ realm, run })`, `Root<T>`): a new owner with no
  parent, run untracked.
- **Effect end** (`EffectEnd`, `@sekhmet/atum/effect-end`): how an effect
  ended, dispatched once on its `ended` signal (a `@sekhmet/dispatch`
  `DispatchSignal<EffectEnd>`): `Disposed()` (its lifetime
  ended) or `Panicked(payload)` (its body panicked; its siblings keep
  running).

## Transactions

- **Transaction**: a `@sekhmet/seshat` transaction on the realm's
  _transaction context_. Writes inside it are tentative: reads see them,
  effects wait for the outermost commit, and a rollback (an `Err`, or a
  throw) puts every signal and memo back. `batch({ realm, run })` is one.
  A write outside any transaction flushes on its own.
- **Hold**: what an effect's first run is outside a transaction: the flush
  waits until it returns, so its writes flush once, but nothing is
  snapshotted, since nothing outside a transaction can roll back.
- **Transaction context** (`realm({ transactions? })`, `realm.transactions()`):
  the seshat context a realm's writes join, its own unless one is passed in.
  Sharing one makes atum commit and roll back together with other
  participants.
- **Participant**: what joins a transaction to be undone or announced.
  The realm takes part once per transaction (its commit flushes, its
  rollback drops the effects queued since), and each cell it changes
  takes part with a snapshot: a signal's value and version, a memo's cache,
  version, color and sources, an effect's color and queued flag, a
  store's record the node it held (a store's field cells take part as
  signal cells do).
- **Flush**: running the queued effects, in passes, once a write outside a
  transaction returns or the outermost transaction commits, or when
  `scheduleFlush` calls it. An effect that writes queues another pass.
- **Pass limit** (100): how many passes one flush may take. Past it, the
  flush drops its queue and panics with `atum/RunawayFlush`.

## Stores

- **Store** (`store({ realm, initial, label? })`, which returns a
  `StorePair<T>`, `{ reader, writer }`): a tree of plain data read field
  by field. A computation reruns only when a field it read changed.
- **Store reader** (`StoreReader<out T>`, a `SignalReader<StoreView<T>>`):
  the half that reads a store: `get()` the _view_, `peek()` the
  _snapshot_, `meta.node()` the store's commit channel.
- **View** (`StoreView<T>`): the read-only Proxy `reader.get()` returns.
  Each property read through it inside a computation tracks that (node,
  key). The view of a node is the same object for the node's whole
  _lineage_; it is never `===` the node. A write through it panics with
  `atum/ReaderWrite`.
- **Snapshot**: the frozen plain data `reader.peek()` returns, the tree as
  it is now. It never changes, and shares every node an update didn't
  touch with the snapshot before it.
- **Node**: one frozen object or array in a store's tree.
- **Plain data**: what a store holds: primitives, plain objects and dense
  arrays of own enumerable data properties. Anything else panics with
  `atum/NotPlainData`.
- **Clone on entry**: everything given to a store, `initial` and each value
  assigned into a draft, is validated and copied, so the store shares
  nothing with the caller.
- **Store writer** (`StoreWriter<in out T>`): the half that writes a store,
  with `update(recipe)`. Invariant, since a draft is read and written.
- **Draft** (`Draft<T>`): the mutable Proxy an update's recipe is handed,
  live only while the recipe runs (after, `atum/DraftEscaped`). Its first
  write copies the node, **copy-on-write**, with its ancestors.
- **Update**: one call of `writer.update(recipe)`, committed as one write:
  each changed field's readers are marked, and the effects flush once. Its
  recipe is synchronous: one that returns a thenable panics with
  `atum/AsyncRecipe`, and nothing commits.
- **Lineage**: a node and the copies updates made of it. A copy keeps its
  base's _record_: the cells made for its keys and its view. A draft moved
  within its own container, or into a container rebuilt from it
  (`d.items = d.items.filter(…)`), keeps its lineage, and so does the
  rebuilt container; placed anywhere else, it is copied, a new lineage.
- **Field cell**: a value-less cell per (lineage, key), made on the first
  tracked read and kept while the lineage lives; an update writes it when
  that key's value changed (a leaf by `Object.is`, a child node by
  lineage). An object's **keys cell** tracks its set of keys; an array's
  `length` cell does that job. A **presence cell** per (lineage, key)
  tracks `in`: an update writes it only when the key comes or goes.
- **Path**: where a value sits, from the root `$`: `$.cart.items[2].qty`.
  Issue values name paths; a field cell's label is the store's label and
  the path its node was first read through (`shop.cart.items[2].qty`).
