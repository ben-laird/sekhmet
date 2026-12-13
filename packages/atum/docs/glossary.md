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

- **Realm** (`Realm`, `realm({ panics, scheduleFlush? })`): one reactive
  world. Every cell and effect belongs to the realm it was made with. The
  realm holds what Solid keeps in module globals: the computation reading
  now, the owner making effects now, and the transaction. So a read tracks
  with no module-level state.
- **Cell**: a signal or a memo; anything a computation can read. Its state
  is a plain record: a value (a memo's _cache_), a _version_ and, for a
  memo, its sources and colour.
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
- **Memo** (`SignalReader<T>`, `memo({ realm, compute, equals? })`): a
  cell derived from what its `compute` reads. It is _lazy_.
- **Lazy**: computing nothing until read, and listening only while read. A
  memo that something tracks is _attached_; when the last reader lets go it
  _detaches_ (closes its edges) but keeps its cache and the versions it saw,
  so its next read only _revalidates_.
- **Equality cut-off** (`equals`, `Object.is` by default): a write of an
  equal value changes nothing, and a recompute to an equal value keeps the
  old version, so the change stops there.
- **`get` and `peek`**: `get()` reads a cell and, inside a computation,
  _tracks_ it, making it a source; `peek()` reads without tracking.
  `untrack({ realm, read })` makes a whole block of reads untracked.

## Propagation

- **Computation**: the reading side of a memo or an effect: the sources it
  read, in order, its colour, and whether it is attached.
- **Source**: a cell a computation read on its last run.
- **Mark**: a `void` message on a cell's nun channel saying "I may have
  changed". Values never travel through nun; marks do.
- **Edge**: a computation's nun subscription to a source's mark channel.
  Tracking a read adds one, dropping a read closes it.
- **Colour** (`Clean`, `Check`, `Dirty`): what a computation knows about
  its sources. A mark from a signal makes it `Dirty` (it must recompute); a
  mark from a memo makes it `Check` (it must ask that memo first). Marking
  only moves a colour up; a marked memo forwards one mark, then nothing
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
  at once, then once per change of what it read.
- **Run** (`EffectRun`): one execution of an effect's body, handed
  `onCleanup`. Each run gets its own lifetime, which the next run ends first.
- **Owner**: the lifetime that owns an effect made now: a `root`'s, or the
  run of the effect it was made in. Ending an owner disposes what it owns.
  An effect made with no owner is a panic (`atum/Unowned`).
- **Root** (`root({ realm, run })`, `Root<T>`): a new owner with no
  parent, run untracked.
- **Effect end** (`EffectEnd`, `@sekhmet/atum/effect-end`): how an effect
  ended, dispatched once on its `ended` signal: `Disposed()` (its lifetime
  ended) or `Panicked(payload)` (its body panicked; its siblings keep
  running).

## Transactions

- **Transaction**: how deep the realm is in writes and batches, and the
  effects queued until the outermost one returns. Each `set` is one;
  `batch({ realm, run })` makes one of many writes.
- **Flush**: running the queued effects, in passes, once the outermost
  write or batch returns, or when `scheduleFlush` calls it. An effect that
  writes queues another pass.
- **Pass limit** (100): how many passes one flush may take. Past it, the
  flush drops its queue and panics with `atum/RunawayFlush`.
