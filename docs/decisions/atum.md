# Atum design

> The decision record for `@sekhmet/atum`, kept as project history. The
> user docs are the package's [README](../../packages/atum/README.md).

Status: **Proposed** (2026-12-12). The package is an unpublished prototype
(`"publish": false`) on `feat/342-atum`, branched from
`feat/113-nun-integration` (main has no nun yet).
[#342](https://github.com/ben-laird/sekhmet/issues/342) is the tracker; this
file is the source of truth for the decisions. Phases 1 and 2 of the design's
plan are built; the owner's decisions below are settled, and every choice
under "Made while prototyping" is a first choice for the owner to accept or
replace.

## The design in one paragraph

nun stays the events layer; atum is the reactive framework built by
assembling and disassembling a graph of nun nodes. Every cell (a signal or a
memo) owns a nun `channel<void>`, and a computation (a memo or an effect)
depends on a cell by subscribing to it, so an edge exists exactly when a nun
subscription does. A write stores the value in the cell, ticks its version,
and sends one mark; marks colour readers `Dirty` (from a signal) or `Check`
(from a memo), a marked memo forwards one mark and an already-marked one
forwards nothing, and a marked effect queues itself. When the outermost
write or batch returns, the realm flushes: each queued effect pulls, asking
its sources in the order it last read them whether their versions moved on,
and runs only if one did. Values never travel through nun.

## Owner decisions (2026-12-12)

### O1. nun stays purely the events layer

No pull or cell kind in nun, and no public current-value node. Values,
versions and the pull phase live in atum; nun carries only `void` change
marks, and an edge exists exactly when a nun subscription does (subscribe
adds an edge, `close()` removes it). This settled the design's OQ-3.

### O2. Push marks down, pull to validate

The three-colour algorithm (Clean/Check/Dirty), as in Reactively,
alien-signals and Preact. Glitch-free: a diamond runs its effect once per
change and never sees a half-updated pair.

### O3. Implicit tracking through the realm

Each cell holds its realm, and `a.get()` registers with the realm's current
computation. No module-level state: nun's P16 applies to atum too, and
readiness's module-level-state check covers `packages/atum/src`.

### O4. A panicking effect ends `Panicked`

As nun's P11 detaches a throwing observer: the effect ends, isolated from its
siblings, reported once by the realm's boundary, and says so through its
`ended` signal.

### O5. Effects flush synchronously, unless deferred

They flush when the outermost write or `batch` returns;
`realm({ panics, scheduleFlush? })` can defer them.

### O6. A flush is capped at 100 passes

Past it, a panic with an issue: `atum/RunawayFlush`.

### O7. Laziness both ways, as two names

`memo` is lazy: it detaches from its sources when unobserved, keeps its cache
and the versions it last saw, revalidates by pulling, and restarts by being
observed. `eagerMemo` is attached from creation and owned (a later phase).

### O8. Owners are found implicitly through the realm

An unowned `effect` (or `eagerMemo`) panics (`atum/Unowned`). The names are
`memo` and `eagerMemo`.

### O9. Smaller settled points

- `changes` (phase 6) doesn't replay; a replaying form would be a second
  name (OQ-8).
- Build on nun's public API only (`channel`, `subscribe`,
  `Subscription.close`, `meta.audience()`); don't change nun (OQ-1). nun
  may expose its event graph someday (#344); atum keeps its source map
  behind one seam (`src/edges.ts`) so it could pull through nun's edges
  instead, and builds nothing for #344 now.
- A nun lazy view restarting fresh while a memo revalidates its cache is
  accepted (OQ-2).
- The package is `@sekhmet/atum` (OQ-9).

## Made while prototyping (phases 1 and 2, for the owner)

### P1. Edges are subscribed as a source is first read

The design subscribes new sources after a compute. atum subscribes each new
source the moment it is first read, and closes the sources a run no longer
read after it returns. Subscribing after the compute would miss an effect's
own write to a signal it read earlier in the same run: the mark would go
nowhere, and the effect wouldn't converge. Subscribe-before-close still
holds, so a kept source never drops to zero observers.

### P2. A read of another realm's cell isn't detected

The design makes it a panic. With no module-level state, a cell of realm B
looks only at B's frame, which has no reader, so a read of it inside a
computation of realm A is silently untracked. Detecting it needs a shared
"current reader" across realms, which is module state. Options: accept and
document it (the current state), or give computations a token the read
compares, which needs a cell to know every realm's frame.

### P3. A runaway flush drops its queue and resets the dropped effects

At the cap, the flush empties its queue, resets each dropped effect to
`Clean` (so a later change queues it again), and panics with
`atum/RunawayFlush` to whoever triggered the flush: the writer, or the
caller of `scheduleFlush`'s callback. The alternative is to end every dropped
effect `Panicked` with the runaway panic, which isolates the cycle but
reports one panic in several places.

### P4. A detached memo validates against a write clock

The realm's transaction counts every write that changed a signal. A memo
records the count when it last validated while detached (or when it detached
`Clean`), and skips the pull when no write has happened since.

### P5. An effect runs at once, inside its own transaction

`effect(...)` runs the body before returning, even inside a `batch`. The
first run is a transaction, so a write it makes flushes when `effect`
returns (and a self-feeding first run converges or hits the cap there).

### P6. `ended` dispatches as the effect starts ending

On disposal it dispatches `Disposed()` when the effect's lifetime starts
ending (its `ending` signal), before the run's cleanups; on a panic it
dispatches `Panicked(payload)`, then ends the lifetime. Either way the
effect has closed its edges first.

### P7. `EffectEnd` is `Disposed | Panicked(payload)`; no `EffectStatus`

`EffectEnd` is structured like `Option`, main/mini, at
`@sekhmet/atum/effect-end`. The design's `EffectStatus` isn't built:
`ended.poll()` already says whether an effect is alive (`Pending`) or how
it ended. The root leaves out the constructors, since `Panicked` is also an
`Outcome`'s.

### P8. A throwing memo propagates, stays `Dirty`, and retries

Phase 5 caches a `Panicked` in the memo. Until then a compute that throws
propagates to its reader (an effect's boundary catches it and ends that
effect), the memo stays `Dirty` with every source it had or read, and the
next read recomputes.

### P9. The validation pull runs inside the effect's boundary

An effect's `Check` pull (refreshing its memos) runs under the boundary with
the body, so a memo that throws while being validated ends that effect,
never the flush or its siblings.

### P10. Effect bodies are synchronous

The body is wrapped so `catchUnwind` never adopts a returned promise; a
promise an effect returns is not awaited.

### P11. `root` is detached and untracked

It owns no parent (Solid's `createRoot`) and clears the reader. A write in
it is still a panic if it runs inside a memo's compute.

### P12. The colour is a string union, internal

`Clean | Check | Dirty` is a private string-literal union on a hot path,
not an `Enum` class; it never leaves the package.

### P13. `Realm` is a `Struct` over internal state

Like nun's `Receiver` over `ReceiverParams`, which no public path exports;
the private-type-ref is allowlisted (#11).

### P14. A transaction level that throws closes without flushing

What it queued waits for the next flush. This is internal: the docs promise
nothing about a `batch` whose body throws, since a transactions framework
(#345) may make it roll back.

## Seams for later

- **Transactions (#345).** `src/transaction.ts` holds the batch depth, the
  queue and the flush. The graph calls only `begin`, `end` (which flushes
  when outermost), `transact` around both, `recordWrite` (ticks the write
  clock and sends the mark) and `enqueue`; nothing else flushes or notifies.
  Every write goes through one function, `write({ cell, value })` in
  `src/graph.ts`, and each cell's state is a plain record (`src/cell.ts`):
  value or cache, version, and a memo's sources and colour.
- **nun's event graph (#344).** `src/edges.ts` is the only module that calls
  nun's graph API (`subscribe`, `close`, `meta.audience().observers()`).

## Deferred

- Phase 3: dynamic-dependency tests (a branch switching, counted through
  `audience(...).observers()`); the rewiring itself is built, since a run
  that drops a read must close its edge for phases 1 and 2 to be correct.
- Phase 4: `eagerMemo`, owner ordering (a nested effect queued in the same
  pass as its parent may run before the parent's re-run disposes it), and
  lazy detach and restart counted through nun's audience.
- Phase 5: a throwing memo caching `Panicked`, reported once.
- Phase 6: `hold`, `changes`, and the benchmark that decides whether a
  lifetime-free low-level nun export is needed.
