# Atum design

> The decision record for `@sekhmet/atum`, kept as project history. The
> user docs are the package's [README](../../packages/atum/README.md).

Status: **Proposed** (2026-12-12). The package is an unpublished prototype
(`"publish": false`) on `feat/342-atum`, branched from
`feat/113-nun-integration` (main has no nun yet).
[#342](https://github.com/ben-laird/sekhmet/issues/342) is the tracker; this
file is the source of truth for the decisions. Phases 1 to 5 of the design's
plan are built, and atum takes part in `@sekhmet/seshat` transactions
(seshat's phase 6, [#345](https://github.com/ben-laird/sekhmet/issues/345),
P17 to P23); the owner's decisions below are settled, and every choice
under "Made while prototyping" is a first choice for the owner to accept or
replace.

## The design in one paragraph

nun stays the events layer; atum is the reactive framework built by
assembling and disassembling a graph of nun nodes. Every cell (a signal or a
memo) owns a nun `channel<void>`, and a computation (a memo or an effect)
depends on a cell by subscribing to it, so an edge exists exactly when a nun
subscription does. A write stores the value in the cell, ticks its version,
and sends one mark; marks color readers `Dirty` (from a signal) or `Check`
(from a memo), a marked memo forwards one mark and then nothing until a
read refreshes it, and a marked effect queues itself once until it runs.
When a write
outside any transaction returns, or the outermost transaction commits, the
realm flushes: each queued effect pulls, asking
its sources in the order it last read them whether their versions moved on,
and runs only if one did. Values never travel through nun.

## Owner decisions (2026-12-12)

### O1. nun stays purely the events layer

No pull or cell kind in nun, and no public current-value node. Values,
versions and the pull phase live in atum; nun carries only `void` change
marks, and an edge exists exactly when a nun subscription does (subscribe
adds an edge, `close()` removes it). This settled the design's OQ-3.

### O2. Push marks down, pull to validate

The three-color algorithm (Clean/Check/Dirty), as in Reactively,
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
`realm({ panics, scheduleFlush? })` can defer them. Since P17, "outermost"
means a write outside any transaction, or the commit of the outermost
seshat transaction.

### O6. A flush is capped at 100 passes

Past it, a panic with an issue: `atum/RunawayFlush`.

### O7. Laziness both ways, as two names

`memo` is lazy: it detaches from its sources when unobserved, keeps its cache
and the versions it last saw, revalidates by pulling, and restarts by being
observed. `eagerMemo` is attached from creation and owned (built in phase
4, P26).

### O8. Owners are found implicitly through the realm

An unowned `effect` (or `eagerMemo`) panics (`atum/Unowned`). The names are
`memo` and `eagerMemo`.

### O9. Smaller settled points

- `changes` (phase 6) doesn't replay; a replaying form would be a second
  name (OQ-8).
- Build on nun's public API only (`channel`, `subscribe`,
  `Subscription.close`, `meta.audience()`, and since #344 `meta.node()`);
  don't change nun (OQ-1). atum keeps its source map behind one seam
  (`src/edges.ts`). _Re-worded 2026-12-13 (#344):_ the seam once read "so
  it could pull through nun's edges instead"; nun's event graph (nun R27
  to R30) gives atum labels and public counting, not a replacement for
  the map. An atum edge carries what a nun link can't: the version each
  source had when read, the order the pull walks, edges kept while a memo
  is detached (O7), and per-transaction snapshots. Moving those into nun
  would break O1 and nun's R26, so the map stays (P24).
- A nun lazy view restarting fresh while a memo revalidates its cache is
  accepted (OQ-2).
- The package is `@sekhmet/atum` (OQ-9).

### O10. A signal splits into a reader and a writer

`signal({ realm, initial, equals? })` returns `{ reader, writer }`, an
object, as nun's `channel()` returns `{ sender, receiver }`. A
`SignalReader<out T>` reads, with `get()` (tracked, through the realm) and
`peek()` (untracked); a `SignalWriter` writes, with `set(value)` and
`update(step)`, and `update` reads the current value untracked. `memo`
returns a `SignalReader<T>`. The combined `Signal<in out T>` is removed and
`ReadonlySignal` is renamed `SignalReader`, with no aliases (pre-1.0).

Why: it is the shape of nun's channel and of machine's `Writer`, handed out
apart from what it writes. Variance comes out right: the reader is
covariant and the writer contravariant in what it accepts, where the
combined type was invariant. Authority is visible: code given a reader
can't write, and a signature says which half it takes. And it keeps
methods, unlike Solid: there is no bare-function reader, and two writer
methods replace Solid's setter overloaded on a value or a function, which
is ambiguous when `T` is itself a function.

## Made while prototyping (phases 1 and 2, for the owner)

### P1. Edges are subscribed as a source is first read

Confirmed by the owner (2026-12-14, #373).

The design subscribes new sources after a compute. atum subscribes each new
source the moment it is first read, and closes the sources a run no longer
read after it returns. Subscribing after the compute would miss an effect's
own write to a signal it read earlier in the same run: the mark would go
nowhere, and the effect wouldn't converge. Subscribe-before-close still
holds, so a kept source never drops to zero observers.

### P2. A read of another realm's cell isn't detected

Owner-confirmed (2026-12-12). The design makes it a panic. With no
module-level state, a cell of realm B looks only at B's frame, which has no
reader, so a read of it inside a computation of realm A is silently
untracked. Detecting it needs module state (a shared "current reader"), a
read that passes the reader through (an explicit `get(reader)`, rejected in
the design's OQ-4), or an opt-in shared realm group, which isn't built. The
README documents the limitation under "Not yet".

### P3. A runaway flush drops its queue and resets the dropped effects

Owner-confirmed (2026-12-12). At the cap, the flush empties its queue, resets
each dropped effect so a later change queues it again, and panics with
`atum/RunawayFlush` to whoever triggered the flush: the writer, or the
caller of `scheduleFlush`'s callback. The alternative was to end every
dropped effect `Panicked` with the runaway panic, which isolates the cycle
but reports one panic in several places.

How the reset works (fixed after review): an effect queues once until it
runs (a `queued` flag), and a memo forwards one mark until a read refreshes
it (a `forwarded` flag), rather than either acting only on its move from
`Clean`. A dropped effect keeps the color it was marked with, clears
`queued`, and clears `forwarded` on every marked memo upstream of it, so no
memo is left marked with no one to pull it, and the next write reaches the
effect. Keeping the color, rather than going back to `Clean`, is
owner-confirmed (2026-12-12): the effect's next run recomputes for the
change it missed.

### P4. A detached memo validates against a write clock

Confirmed by the owner (2026-12-14, #373).

The realm counts every write that changed a signal. A rollback never
turns the count back (P21): a clock that only moves forward can only make a
detached memo revalidate, never skip a revalidation it needs. A memo
records the count when it last validated while detached (or when it detached
`Clean`), and skips the pull when no write has happened since.

### P5. An effect runs at once, inside its own transaction

Confirmed by the owner (2026-12-14, #373).

`effect(...)` runs the body before returning, even inside a `batch`. The
first run is a transaction, so a write it makes flushes when `effect`
returns (and a self-feeding first run converges or hits the cap there).
Since P18 that is a hold outside a transaction, and part of the open one
inside it.

### P6. `ended` dispatches as the effect starts ending

Confirmed by the owner (2026-12-14, #373).

On disposal it dispatches `Disposed()` when the effect's lifetime starts
ending (its `ending` signal), before the run's cleanups; on a panic it
dispatches `Panicked(payload)`, then ends the lifetime. Either way the
effect has closed its edges first.

### P7. `EffectEnd` is `Disposed | Panicked(payload)`; no `EffectStatus`

Confirmed by the owner (2026-12-14, #373).

`EffectEnd` is structured like `Option`, main/mini, at
`@sekhmet/atum/effect-end`. The design's `EffectStatus` isn't built:
`ended.poll()` already says whether an effect is alive (`Pending`) or how
it ended. The root leaves out the constructors, since `Panicked` is also an
`Outcome`'s.

### P8. ~~A throwing memo propagates, drops its cache, and retries~~

_Superseded by phase 5 (P27 to P31, 2026-12-13): a throwing memo caches
its panic, reported once, and its readers meet it without a recompute.
What stays from below: a read that throws is still tracked, and a value
after a panic ticks the version. A throw that escapes the realm's
boundary (a hook that threw while reporting) still leaves the memo
`Dirty` with no cache, as below._

Phase 5 caches a `Panicked` in the memo. Until then a compute that throws
propagates to its reader (an effect's boundary catches it and ends that
effect), and the memo stays `Dirty` with every source it had or read and
**no cache**, attached or detached, so the next read recomputes (keeping the
stamps of a throwing run used to let a detached memo serve its stale cache).
Its next compute gets `None` as the previous value, and whatever value it
computes ticks the version, even one equal to the value before the throw,
so its readers rerun.

A read that throws is still tracked, so an effect that catches a memo's
throw keeps the memo as a source and hears it recover. A source that throws
while a reader validates it counts as changed: the reader reruns and meets
the throw in its own read. The cost until phase 5: that throwing compute
runs twice, once in the validation and once in the reader's read; accepted
by the owner until phase 5 (2026-12-12).

### P9. The validation pull runs inside the effect's boundary

Confirmed by the owner (2026-12-14, #373).

An effect's `Check` pull (refreshing its memos) runs under the boundary with
the body, so a memo that throws while being validated ends that effect,
never the flush or its siblings.

### P10. Effect bodies are synchronous

_Replaced by the owner (2026-12-14, #373): a body that returns a thenable
panics with `atum/AsyncEffect`, as the store's `atum/AsyncRecipe` (S19) and
seshat's `seshat/AsyncBody` do (P35)._

The body is wrapped so `catchUnwind` never adopts a returned promise; a
promise an effect returns is not awaited.

### P11. `root` is detached and untracked

Confirmed by the owner (2026-12-14, #373).

It owns no parent (Solid's `createRoot`) and clears the reader. A write in
it is still a panic if it runs inside a memo's compute.

### P12. The color is a string union, internal

Confirmed by the owner (2026-12-14, #373).

`Clean | Check | Dirty` is a private string-literal union on a hot path,
not an `Enum` class; it never leaves the package.

### P13. `Realm` is a `Struct` over internal state

Like nun's `Receiver` over `ReceiverParams`, which no public path exports;
the private-type-ref is owner-accepted (2026-12-12). Since #11's one-run doc
lint, a type from a sibling package no longer counts as private, so the one
entry left is `Realm`'s `RealmState`, allowlisted until #342 in
`scripts/ci/src/readiness/allowlisted.ts`.

### P14. ~~A transaction level that throws still flushes, then rethrows~~

_Superseded by P17 (2026-12-13): a throwing `batch` rolls its writes back,
then rethrows._

Owner decision (2026-12-12), interim. A `batch` (or any transaction level)
whose body throws flushes its queued effects in a `finally`, as Solid does,
when it is the outermost level, then the throw propagates. Once seshat
drives atum's batch (#345, phase 6), a throwing body rolls its writes back
instead, superseding this. The public docs say only that the batch's effects
still run if its body throws, and that this will become a rollback.

### P15. The writer's `update` sees a second type parameter

Owner-confirmed (2026-12-12). O10 asks for a contravariant writer that also has `update`, and those
conflict: `update(step: (previous: T) => T)` hands the step a `T`, so `T`
sits in both positions and `SignalWriter<in T>` fails TypeScript's variance
check (TS2636). It is unsound too: a writer of animals narrowed to a writer
of cats would hand a cat-only step a dog. The writer is
`SignalWriter<in T, out P = T>`, with `update(step: (previous: P) => T)`:
`T` is what it accepts, `P` what `update`'s step sees. A signal hands out a
`SignalWriter<T>` (`P = T`), so the second parameter shows only when a
writer is narrowed: a `SignalWriter<Animal>` is a
`SignalWriter<Cat, Animal>`, not a `SignalWriter<Cat>`. The alternatives
were an invariant writer (losing O10's variance) or `update` off the writer
(losing O10's method).

A store's writer is the exception, and invariant: `StoreWriter<in out T>`
(S3, owner, 2026-12-13), since its draft reads and writes.

### P16. The pair is a `SignalPair<T>`, and examples keep it whole

Owner-confirmed (2026-12-12). What `signal` returns is named `SignalPair<T>`, not `Signal<T>` (nun's is
`Channel<T>`, after its function): reusing `Signal` for the pair would read
like the combined type O10 removed. Examples and tests with one signal may
destructure `{ reader, writer }`; with several, they keep each pair whole
and write `celsius.reader.get()` and `celsius.writer.set(25)`, as nun's
docs write `metrics.sender.send(…)`.

## Transactions (seshat's phase 6, #345)

Settled by the owner in seshat's design (2026-12-12): the adapter lives in
atum, which depends on seshat, and seshat never imports atum (OQ-3); the
realm takes an optional context and makes a private one otherwise (OQ-10);
rollback is exact, its cost accepted (OQ-4); undo entries restore directly
(seshat decision 12); a sync `transact` returns `Result`, and a panic
propagates after rollback (OQ-2). Every choice below was made while
building it (2026-12-13); the owner decided each on 2026-12-13, as marked
under its heading.

### P17. atum is a seshat participant, and `batch` is a transaction

Owner-confirmed (2026-12-13).

`realm({ panics, scheduleFlush?, transactions? })` takes a seshat
`TransactionContext`, or makes a private one. `src/transaction.ts` is the
adapter; under an open transaction on the context:

- **The realm enlists first**, keyed by its state, at its first change in
  each transaction, so its rollback runs after every other atum undo entry
  of that transaction. Its snapshot is the length of the queue and of the
  deferred closes; its rollback trims both back (not clears them: a
  savepoint's abort must keep what the outer transaction queued), and its
  commit runs the deferred closes, then the one flush.
- **A write enlists its cell** with `{ value, version }`.
- **A memo enlists before it changes,** when marked or when a read is about
  to refresh it, not only when it recomputes, with its cache, version,
  color, `forwarded` flag, `validatedAt`, attachment, and each source's
  edge, version and subscription. Restoring the color and flag too means
  a rollback leaves no memo marked for a change that never happened.
  (Fixed 2026-12-13: as first built, the mark handler set the color and
  `forwarded` without enlisting, so after a rollback the memo stayed
  forwarded and its effect never heard a change again.)
- **A marked effect enlists** its color and queued flag.
- **A subscription opened** gets an undo entry that closes it; **one
  closed** waits in the realm's deferred closes for the commit, so a
  rollback finds it still open. Observer counts never drop inside a
  transaction, so a memo never detaches in one.

A write outside any transaction applies and flushes at once, as before:
there is no implicit transaction per write, so a plain `set` pays nothing
for rollback. `batch({ realm, run })` is
`transact({ context, run: () => Ok(run()) })`: it returns its body's value,
and a throw rolls its writes back and rethrows (superseding P14). It
stays as sugar, a transaction that aborts only by throwing; a `Result`
abort is seshat's `transact` on a context the caller made and passed to
the realm. Inside another transaction on the same context, a `batch` is a
savepoint: its throw undoes only its writes, and the outer body may catch
it and commit. atum's own batch depth is gone.

### P18. Only an effect's first run joins a transaction; later runs don't

Owner-confirmed (2026-12-13). For a run whose writes must be all or
nothing, the effect wraps them in `transact` on `realm.transactions()`
(added for this), so a panic rolls them back, then ends the effect; the
transactions guide shows it.

Inside an open transaction, P5's first run is part of it: its writes are
tentative and flush at the outermost commit. Outside any transaction, it
is a **hold** (`hold` in `src/transaction.ts`, a counter the flush waits
on), not a transaction of its own (revised 2026-12-13, and the hold
confirmed by the owner the same day). As first built it
was always a seshat `transact`, so every `effect(...)` at top level paid
a level, an undo entry per subscription and a snapshot per memo it read,
for nothing: outside a transaction nothing can roll back, and the run
needs only its writes to flush once, when `effect` returns, which a hold
gives. A body that panics is caught by the effect's boundary, so its
writes stay, as they do for a run at a flush. Runs at a flush are not transactions: each re-run of a parent
disposes the effects its last run made, and disposal can't be undone
(P20), and every memo a run refreshed would pay a snapshot. Making every
run a transaction, so a panicking run's writes roll back, is the
alternative.

### P19. An effect made inside a transaction runs at once, and a rollback disposes it

Owner-confirmed (2026-12-13).

It keeps P5: the first run happens before `effect` returns, so it sees the
transaction's tentative values, like any read in the body, and its side
effects can't be undone. A rollback of the transaction that made it ends
its lifetime, running its cleanups, since that transaction never happened.
The alternative was to defer its first run to the commit, which changes P5
inside every `batch`.

### P20. An effect disposed inside a transaction keeps its edges until the outermost settles

Revised by owner decision (2026-12-13): seshat gained settle hooks for it.

Disposal isn't transactional: a lifetime that ended stays ended. Closing
the effect's edges at once would let its sources' memos detach, and a
rollback would then restore memos that think they are attached with
closed subscriptions. So the effect stops hearing marks at once, and its
edges close in a seshat settle hook (`tx.onSettle`, seshat decision 14),
once the outermost transaction commits or rolls back. A savepoint passes
its settle hooks up even when it rolls back, so the edges never linger
and observer counts never stay inflated (revised 2026-12-13: as first
built, a savepoint's rollback whose parent had no realm entry left them
for the realm's next write).

### P21. The write clock never turns back

Owner-confirmed (2026-12-13).

A rollback restores versions, caches and `validatedAt`, but not the
realm's write count (P4), so a detached memo always revalidates after a
rollback.

### P22. Graph changes during a rollback are direct

Revised by owner decision (2026-12-13): seshat gained `isRollingBack`.

While any transaction on the realm's context rolls back
(`isRollingBack(context)`, seshat decision 14), closing an edge or
refreshing a memo is direct, never registered, as seshat decision 12
requires; detaching an effect a rollback disposed waits for a settle hook,
the one registration a rollback allows. Revised 2026-12-13: as first
built, the realm kept its own `restoring` flag, set only around atum's own
undo entries. A write during a rollback still goes to seshat and panics
with `seshat/WriteDuringRollback`, as from a user's undo entry or an
effect's cleanup run by such a disposal.

### P23. A deferred flush that arrives inside a transaction joins it

Owner-confirmed (2026-12-13), with the fix below.

With `scheduleFlush`, a flush that arrives while a transaction is open on
the realm's context enlists the realm in it and waits, so the commit
flushes. A rollback trims back to what was queued before the transaction
and, if anything is left, settles the realm again in a settle hook, once
the outermost transaction has settled, so the postponed work still flushes
(fixed 2026-12-13: as first built, a rollback kept the work but scheduled
nothing, so committed effects never ran).

## nun's event graph (#344)

### P24. A reader shows its cell's node; signals and memos take a label (owner, 2026-12-13, #344)

- **`SignalReader` gains a read-only `meta: { node }`** (owner, the nun
  design's question 9, reversing the 2026-12-12 choice not to widen the
  API): `node()` is the main `GraphNode` handle (nun R27: a handle per
  form; atum hands out main values) of the channel the cell's change
  marks travel on, a representation of it, never a way in (nun R27), so it
  grants nothing a reader didn't have. `meta` is set once per reader, so
  reading it allocates nothing beyond the handle nun builds on first ask.
  A memo's reader has one too.
- **What it shows.** Each computation reading the cell now is one of its
  `listeners()`, a `Subscriber()`, since an atum edge is a nun
  subscription, so a test counts edges with `listeners().length`. atum's
  graph isn't drawn connected (a memo's node doesn't list the cells it
  reads as sources): that would need nun's `follow` (nun R28), which
  `OperatorSink` doesn't offer users, and atum builds on nun's public API
  only (O9).
- **`signal` and `memo` take an optional `label`**, passed to the cell's
  channel, so the node's `label` is the cell's.
- **The source map stays** (O9, re-worded): nun's graph gives labels and
  public counting, not versions, read order, detached edges or
  transaction snapshots.

## Phase 4: owners and laziness (#342)

Built 2026-12-13. The owner confirmed the five choices below as built,
2026-12-13.

### P25. The flush runs owners first (confirmed by the owner, 2026-12-13)

An effect made inside another's run is owned by that run, and the owner's
next run disposes it. As first built, the flush ran a pass in the order
effects were marked, so a child marked before its owner (a `batch` that
clears the name, then the login) ran once on the change its owner was about
to dispose it for: a greeting greeted the name a logout cleared, a
half-updated pair across owner and child. `tests/owner-ordering.test.ts`
pins it, and failed before the fix.

Now each queued work knows the work of the effect that owns it
(`QueuedWork.owner`, `undefined` under a `root`, read from the realm's
frame as `ownerWork`). Before running a work, the flush walks its owners
and runs every one that is queued, outermost first (Solid's `runTop`); a
pass skips its own later entry for an owner it ran early. A queued owner
marked by an effect earlier in the same pass (its entry waits in the next
pass) runs early too, so the rule holds across passes, not just within
one. A child the owner's re-run disposed does nothing; one it kept (the
owner validated `Clean`, or didn't make it again) runs after it.

The walk costs nothing while no owner is queued (fixed after review,
2026-12-13: as first built, every queued work walked its whole owner
chain, so 2,000 leaves under an 800-deep chain spent most of a flush
walking). Each owner's work counts the live works it owns (`adopt`,
released when the owned work ends), and the realm's flush counts the
works that are queued and own something (`queuedOwners`), kept in step by
every change to an owner's queued flag, a rollback's restore included.
While that count is zero, no work can have a queued owner, so a pass runs
each work without walking up. With the walk gone, the depth cost left in
that probe is `@sekhmet/lifetime`'s: a child lifetime under an 800-deep
chain costs about 18 times one under a root.

The alternative was to sort each pass by owner depth: simpler, but blind
to an owner marked during the pass, and it reorders unrelated effects.
Confirmed by the owner (2026-12-13): owners are found by walking up from
each work (`runTop`-style), not by sorting by depth. The count of queued
owners only skips that walk when it can find nothing; what it finds, and
the order it runs them in, are unchanged.

### P26. `eagerMemo` is owned, refreshed at the flush, and lazy once disposed (confirmed by the owner, 2026-12-13)

Confirmed by the owner (2026-12-13), as built: an eager memo is owned like
an effect and disposed with its owner; after disposal it carries on as a
lazy memo; a throw at a flush is reported and met again on the next read,
until phase 5 (since phase 5, met again from the cache: P31); and its first compute runs at the `eagerMemo` call, a throw
there reaching the caller.

`eagerMemo({ realm, compute, equals?, label? })` takes `MemoOptions` and
returns a `SignalReader<T>`, as `memo` does (O7, O8; the design's OQ-10
named it). Built so:

- **Owned, like an effect.** It takes the owner now (a `root`'s run or an
  effect's run) and panics with `atum/Unowned` without one, inside a
  memo's compute too. It gets a child lifetime of its owner, so ending the
  owner, or the owner effect's next run, disposes it, and P25's order
  applies: its queued refresh carries its owner's work, so an owner whose
  re-run replaces it runs first, and its own queued refresh never runs on
  that change. A reader that pulls it first still recomputes it: an effect
  not owned by that owner, queued earlier in the pass, reads the old eager
  memo before the owner's re-run disposes it, as it would a lazy memo
  (corrected after review, 2026-12-13: this once said it never computes on
  that change).
- **Pinned.** A memo cell gains `pinned`: while its owner lives it stays
  attached with no observer (its source edges open, counted by each
  source's `listeners()`), and a reader's arrival or departure neither
  attaches nor detaches it.
- **Computed at once, refreshed at the flush.** It computes before
  `eagerMemo` returns (a throw there disposes it and reaches the caller),
  untracked by the computation that made it. Each mark queues one refresh
  in the realm's flush, beside the effects; the refresh is a pull, so an
  effect that already read it costs nothing more. A compute that throws at
  a flush is caught by the realm's boundary and reported once, and since
  phase 5 the memo caches the panic (P27), so a later read meets the very
  same panic, with no recompute and no second report (P31). _Until phase 5
  (2026-12-13), it kept P8's state (`Dirty`, no cache), so the next read
  computed and threw again._
- **Disposed, it becomes a lazy memo.** Disposal unpins it and, once
  nothing observes it, detaches it, keeping its cache, as a lazy memo does
  when its last reader leaves. Reading it after still works. Disposal also
  drops its link to its owner's work, and its lifetime lives outside the
  memo's own closures, so a reader kept after the owner holds no dead
  owner, its lifetimes or its owner chain alive (fixed after review,
  2026-12-13; an ended effect drops its owner link the same way). The
  alternatives were a read that panics after disposal, or closing it for
  good; both make a reader outliving the owner a hazard.
- **Transactions (P17 to P23).** Its mark handler is a memo's, so it
  enlists its state before a mark changes it; its queued flag enlists too,
  so a rollback leaves no refresh queued for a change that never happened.
  A write inside a transaction refreshes it at the outermost commit; a read
  inside sees tentative values and a rollback restores its cache. Made
  inside a transaction that rolls back, it is disposed (as P19's effect).
  Disposal inside one detaches it in a settle hook (as P20's effect).
- **Stores.** A store's cells are value-less signal cells (S5), so an
  eager memo over a view tracks per field like any computation and
  refreshes only for the fields it read (`tests/store-owners.test.ts`).

### Lazy detach and restart, counted

No new mechanism: O7's laziness, shown from the public API through each
reader's `meta.node().listeners()` (P24) in `tests/lazy-detach.test.ts`. A
memo's last observer leaving leaves it and its source with no listener; a
read while detached pulls a fresh value without adding one; the next
tracked read attaches it again, and its cache spares the recompute when no
source changed; one observer leaving of two keeps it attached. An eager
memo listens while owned, observed or not, and holds a lazy memo it reads
attached until its owner ends (the design's "eager below lazy keeps the
lazy chain attached"). `src/edges.test.ts` keeps the pin's internals: a
pinned memo neither detaches when released nor attaches twice when a
reader arrives.

## Phase 5: a throwing memo caches its panic (#342)

Built 2026-12-13. The owner confirmed P27 to P31 as built, 2026-12-13:
the behavior each describes. Since then, review fixes changed two
mechanisms without changing that behavior: the cache became a plain
`Settled` record rather than the mini `Outcome` class (P27, for speed),
and a cycle's edges take their memo's settled version (P32), which P30's
"what the compute read" now includes. P32 is a fix, and P33 the owner's
own decision. `tests/memo-panics.test.ts` shows it from the public API
(its first eight scenarios failed before the change), and
`src/memo.test.ts` pins the details.

### P27. A memo caches an `Outcome`, and a cached panic rethrows the same `Panic` (confirmed by the owner, 2026-12-13)

A memo's cache is a `Settled<T>` (`src/cell.ts`), an `Outcome`'s two
variants as a plain record: `{ kind: "Ok", value }`, or
`{ kind: "Panicked", payload }` when its compute threw. A throw from the
compute, or from its `equals`, is routed through the realm's panic
boundary (`caught` in `src/graph.ts`), which reports it once and wraps a
foreign throw in a `Panic (Foreign)` whose `cause` is the thrown value;
the memo caches that payload, goes `Clean`, and every read rethrows that
very object unchanged, as an `Outcome`'s `unwrap` would. So:

- **Reported once.** The realm's runtime reports by identity: the memo's
  boundary is the innermost and reports the panic as the compute throws;
  every reader's rethrow is the same object, so an effect's boundary, or
  another memo's catching it in its own compute, doesn't report it again.
  `tests/memo-panics.test.ts` counts it with a hook: one report for a
  diamond of two memos, two effects and an eager memo over one panic.
- **Every reader meets the same panic,** an effect ending `Panicked` with
  exactly the reported payload. A memo that reads a panicked memo caches
  the same payload, so the panic travels down a chain unchanged.
- **Computed once per change.** P8's validation case is gone: a reader
  validating the memo recomputes it once, the panic is cached, and the
  reader's own read meets the cache.

Why a boundary at all: caching a throw is catching it, and the patterns skill's
rule 3 forbids catching without reporting; and the readers served from the
cache are not the caller the compute threw to, the case rule 2 gives a
boundary to. The boundary is entered only on a throw (a `catch` that
rethrows into `catchUnwind`), so a compute that returns pays no `Vow`.

What it costs a memo that never throws (fixed after review, 2026-12-13).
As first built, the cache was a mini `Outcome` class, read with its
`unwrap` and built with `Ok` through a closure per recompute: a cached
`peek()` went from 2.9 ns to 28.3 ns, a detached chain of 50 memos from
10.6 to 19.0 µs per update, and the same chain under an effect from 75 to
83–86 µs. The plain record is read with one property check and built
inline. Measured with the review's probes (2026-12-13, same machine,
two runs each, the chains a median of five, base `cde5d2a8`): a cached `peek()` 3.4 ns (base
2.9), the detached chain 11.7–12.3 µs (base 10.6–10.8), the chain under
an effect 78–81 µs (base 75). What remains is the cycle guard (P32): the
`validating` check on each read, and the flag and `try`/`finally` around
each validation and slow refresh. The phase 6 benchmark decides whether
it needs more.

The alternative to resuming the same `Panic` was a new panic per read,
wrapping the cached one: each would be a new identity, reported again by
every boundary it reached, breaking "reported once", and two readers
couldn't tell they met one failure.

What changes for a reader: a memo's read used to throw what the compute
threw; it now throws a `Panic`, the foreign throw its `cause` (as legacy.md
says of any caught payload: read `.cause`). And a throw that user code
catches around a memo read is reported anyway, once, since the memo
caught it first. A throw that escapes the boundary itself (a hook that
throws while reporting, `panic/HookFailure`) isn't cached: the memo keeps
P8's state (`Dirty`, no cache), and the throw propagates.

One exception to "reported once", by the owner's decision (P33): a panic
first computed inside a transaction that rolls back is computed and
reported again by the next read, since the rollback puts the memo back as
it was, uncomputed.

### P28. Entering `Panicked` ticks the version; the very same panic doesn't (confirmed by the owner, 2026-12-13)

- **Value → panic ticks,** so every reader holding the old version reruns
  (or, validating, counts it changed) and meets the panic.
- **Panic → value ticks,** whatever `equals` would say: `equals` is never
  handed a panic, and the value before the panic isn't compared (as P8
  had it). The compute after a panic gets `None` as its previous value.
- **Panic → panic ticks,** unless the payload is the very same object,
  which keeps the version as an equal value does: a memo that rethrows a
  source's cached panic while another source changed reruns none of its
  readers. A different panic, even with the same message, ticks.

The alternative was not to tick on entering `Panicked` and to make
validation look at the outcome instead; the version is already what every
reader compares, so the panic rides on it.

### P29. `peek()` rethrows a cached panic (confirmed by the owner, 2026-12-13)

`peek()` is an untracked read of the memo's value, and a panicked memo has
none to give, so it rethrows the same panic as `get()`, untracked. The
alternative, a `peek` that returns the last good value or `undefined`,
would hand out a value the memo's own readers never see.

### P30. A cached panic stands on what the compute read before it threw (confirmed by the owner, 2026-12-13)

A compute that throws ends its run as one that returned (`endRun`): its
sources are exactly what it read before the throw, and the ones it no
longer read close, as a value's do. A deterministic compute's panic is a
function of those reads, so a change to any of them recomputes it, and a
change to a source it never reached can't. P8's union of old and new
sources (`abandonRun`) stays only for the throw that escapes the boundary,
which caches nothing. The cost: a compute that throws because of something
untracked recovers only when a tracked source changes, as a value would.

### P31. An eager memo's refresh at a flush reports a panic once, and never rethrows it (confirmed by the owner, 2026-12-13)

Its queued refresh brings the memo up to date without reading the outcome
(`refreshMemo` in `src/graph.ts`), so a compute that throws at a flush is
reported once by the memo's own boundary, cached, and the flush goes on;
the refresh rethrows nothing, so nothing reaches the flush or another
boundary. The refresh keeps its own `catchUnwind` only for a throw that
escapes the memo's boundary. A later read, an effect's or anyone's, meets
the cached panic with no recompute and no report. A first compute that
throws, at the `eagerMemo` call, is cached and reported the same way, then
rethrown to the caller, disposing the memo, as P26 had it.

### P32. A cycle's panic is computed once per change (fixed after review, 2026-12-13)

Confirmed by the owner (2026-12-14, #373).

As first built, a memo that read itself, or two memos in a cycle, cached
the `atum/CircularMemo` panic but kept the edge its circular read made (a
read is tracked even when it throws, P8, and P30 keeps a panicking run's
reads). The next validation walked that edge back into the memo, refresh
into validation into refresh, until the stack overflowed, each frame
recomputing and reporting: 2,513 computes and reports for one read of a
self-reading memo after an unrelated write, where base computed once.
`src/memo.test.ts` pins both cases and failed before the fix.

Now a memo marks itself `validating` while it pulls its sources (its
`computing` flag already covered its compute), and:

- **Validation that reaches it again returns its cache,** and the outer
  refresh decides: nothing in a cycle changed unless something outside it
  did.
- **A compute that reads it while it validates is a cycle,** and panics
  with `atum/CircularMemo`, as a read while it computes always did, rather
  than computing from a cache about to change.
- **An edge read from it mid-refresh takes its settled version** (the
  memo's `cycle` list, given its version as its refresh ends): read while
  it computed or validated, the edge saw a version about to move on, and
  would count as changed forever. So the cycle's edges stay, and a change
  to a source the cycle read (the flag that makes it a cycle) recomputes
  it and lets it recover, while an unrelated write computes nothing.

The alternative, never tracking a read that raised `atum/CircularMemo`,
fixes the self-read but leaves the second memo of a two-memo cycle with no
edge to the first, so it would serve its panic forever after the cycle
broke.

A cycle whose memo catches the circular panic settles by read order
(found in review, 2026-12-14): in `a = try b catch 0` and `b = a + 1`,
reading `a` first settles `a` at `0` and leaves `b` with
`atum/CircularMemo`, while reading `b` first settles `b` at `1` and `a`
at `0`. Each keeps what it settled until a source outside the cycle
changes. The README lists it under "Not yet".

### P34. A cycle nothing outside observes detaches (fixed after review, 2026-12-14)

Confirmed by the owner (2026-12-14, #373).

Found in review (#362): a memo detached only when its observer count
fell to zero, and a cycle's own edges (P30 keeps a throwing read's edge,
P32 keeps the cycle's) count as observers. So a cycle that was ever
observed stayed attached for good once its last effect ended, listening
to its sources: a self-reading memo, two memos in a cycle, and an eager
memo in a cycle through a lazy one once its owner ended.

Now a memo that loses an observer with others left checks whether every
one left is an edge from a memo in its own cycle (the attached memos it
reaches through its sources and that reach it back), with no member
pinned by an owner. If so, the whole cycle detaches together, keeping
its caches, so P32's guarantees hold detached as they do attached:
computed and reported once per change, recovered once a source the
cycle read breaks it. An observer outside the cycle keeps it attached.
The check walks the memo's attached sources only when it keeps an
observer, so a memo losing its last observer costs what it did.
`tests/lazy-detach.test.ts` counts the three cases through each
reader's `meta.node().listeners()`, and failed before the fix. The
alternative, not counting a memo's edges to itself, misses a cycle of
two or more.

### P35. An effect whose body returns a thenable panics with `atum/AsyncEffect` (owner, 2026-12-14, #373; replaces P10)

P10 left a promise an effect's body returned unawaited, so an `async`
body failed silently: it stopped tracking at its first `await` (only the
reads before it count as the run's reads), and a throw after it was
lost, never reaching the realm's boundary or the effect's `ended`. The
rest of the repo refuses an async body loudly: seshat's `transact`
panics with `seshat/AsyncBody`, and a store update's recipe with
`atum/AsyncRecipe` (S19).

Now an effect follows S19 exactly. Once the body returns, atum reads
`then` off what it returned, once, through `Reflect.get` (a throwing
getter counts as no thenable). On a thenable it first hands a native
promise a rejection handler through `Promise.prototype.then` captured at
load, whose brand check leaves a foreign thenable alone, so no rejection
escapes unhandled and none of the caller's methods is called; then it
panics with `atum/AsyncEffect`. The check is internal `src/thenable.ts`,
shared with the store's update. The panic is raised inside the run, so
the effect's own boundary catches it as it catches a body's synchronous
throw: that effect ends `Panicked`, reported once, its reads stand as a
throwing body's do, and the flush and its siblings carry on. A first
run inside `effect(...)` (P5) panics the same way, and `effect` returns
an effect already ended. An eager memo's compute runs through its
memo's cell, not this path, so a compute returning a promise is still
cached as its value.

### P33. A rollback restores a memo exactly, even a panic that didn't depend on it (owner, 2026-12-13)

Found in review (2026-12-13): a memo first read inside a `batch` computes
and caches its panic there; the rethrow aborts the batch, and the rollback
restores the memo's snapshot (P17), taken before the read: never
computed. So the next read computes again and reports a second, different
`Panic`, though the panic depended on nothing the transaction wrote. The
owner's decision (2026-12-13): keep the snapshot rule and document it. A
rollback restores every memo it touched exactly; a memo can't tell which
of its changes a rollback should keep without a per-change dependency
check, which is cost and a second rule. `tests/memo-panics.test.ts` pins
it ("a panic first computed inside an aborted batch is computed and
reported again").

### Lazy memos, transactions and stores

No new mechanism. A detached memo validates its cached panic by the write
clock and its sources' versions, as a value (P4): with no write since, it
rethrows the same panic; after one of its sources changed, it recomputes,
so it never serves a stale panic or a stale value. A transaction's memo
snapshot (P17) already holds the cache, so a rollback puts back a value
over a tentative panic, or the very same panic object over a tentative
value, with no recompute. By the same rule it puts back a memo that was
never computed (P33): a panic first computed inside a rolled-back
transaction is gone after it, and the next read computes and reports it
again, a new `Panic`. A memo over a store view caches a panic as over
a signal, and a change to a field it didn't read recomputes nothing.

## Store (#359)

A store is a tree of plain data read field by field: a reader of a store
reruns only when a field it read changed, not when anything in the tree
did. [#359](https://github.com/ben-laird/sekhmet/issues/359) is the
tracker. S1 to S6 are the owner's decisions (2026-12-13); S7 to S9 were
built as the design recommended, and the owner confirmed them with S11 to
S18 (2026-12-14, #373).

### S1. A store splits into a reader and a writer; `get()` is the proxy (owner, 2026-12-13)

`store({ realm, initial, label? })` returns a `StorePair<T>`,
`{ reader, writer }`, as `signal` does (O10). `reader.get()` returns a
read-only Proxy view of the tree: each property read through it inside a
computation tracks just that (node, key). `reader.peek()` returns the
frozen snapshot, free to get and safe to hand out. `get()` itself tracks
nothing; the reads through the view do.

`StoreReader<out T>` extends `SignalReader<StoreView<T>>`: the view and the
snapshot share one static type, so a store reader passes wherever a signal
reader is wanted. Making `get()` return the view, rather than the reader
being the view (`shop.reader.cart`), keeps data keys named `get`, `peek` or
`meta` from clashing, and tracking starts at a visible call.

### S2. Writes go through a draft; three writer forms over one commit path (owner, 2026-12-13)

Writes go through a draft function, not Solid's path segments. The writer
has three forms, all over one commit path:

- `update(recipe)`: an Immer-style mutable draft, copy-on-write, so the
  old and new trees share what didn't change. The recipe returns `void`,
  and its return is ignored: replacing is `set`'s job.
- `set(next)`: a whole replace that skips any subtree whose identity
  didn't change (store phase 3).
- `reconcile({ value, key })`: a keyed replace for fresh server data,
  keeping matched rows' proxies (store phase 3).

Store phases 1 and 2 build `update`; `set` and `reconcile` aren't declared
until store phase 3 builds them.

### S3. The writer is invariant: `StoreWriter<in out T>` (owner, 2026-12-13)

Not contravariant like O10's `SignalWriter` (P15): a draft reads and
writes, so a writer narrowed by variance would let a widened writer write a
dog through a `Cat` draft. The variance is the type's honest one.

### S4. Frozen copy-on-write nodes, cloned on entry, plain data only (owner, 2026-12-13)

- **Nodes are immutable.** Every object and array in the tree is frozen
  (with an `Object.freeze` captured at load); an update copies the nodes
  it changes and their ancestors, shallowly, and shares the rest.
- **New data is cloned on entry,** `initial` and every value a recipe
  assigns, not frozen in place: validation walks the data anyway, and
  cloning keeps the caller's aliases, Proxies and getters out of the
  kernel, leaves the caller's object untouched, and un-shares a DAG, since
  lineage (S5) needs a tree.
- **Plain data only:** primitives, plain objects (`Object.prototype` or a
  null prototype) and dense arrays, with own enumerable string-keyed data
  properties. Anything else, an accessor, a symbol, a sparse array, a
  cycle, a function, a class instance, a `Map`, `Set` or `Date`, panics
  with `atum/NotPlainData`, whose value is `{ path, found }`. `Map`, `Set`
  and an opaque-leaf marker come later; there is no compile-time
  `Storable<T>`, since types are structural and can't see a class
  instance.
- **Bad data panics,** rather than returning a `Result`: parse outside
  data with a schema first.

### S5. Cells are value-less, per path, keyed by lineage, and kept while their node lives (owner, 2026-12-13)

- **A cell is a `SignalCell<void>` with `equals: () => false`,** used only
  for its version and marks; a commit writes it through `graph.ts`'s
  `write`, which enlists, ticks and marks. It holds no value, because a
  cell made lazily inside a transaction would keep a tentative value
  after a rollback.
- **Made on the first tracked read** of a (node, key): an untracked read
  allocates nothing. `in` tracks the key's presence cell, and listing
  keys the node's keys cell (an array's is its `length` cell); S20 says
  why (owner, 2026-12-13).
  A symbol key and an array's prototype keys (`map`, `Symbol.iterator`)
  are untracked; on an object every string key is tracked, even one named
  like a prototype's (`constructor`, `toString`), since a recipe may add it
  as an own key (fixed after review, 2026-12-13: as first built, such a
  key was never tracked, so adding it reran nothing).
- **Keyed by lineage,** not by path or raw identity: each node has a
  record (`{ current, cells, view }`), and a copy-on-write copy inherits
  its base's record, so a view stays the same object across edits and
  moves within its list. A path key would follow the index, not the item;
  raw identity fails because copy-on-write renews every ancestor.
- **Kept while their node lives (Solid's behavior),** never cleaned up: a
  detached memo keeps its edges and revalidates by version (P4), so a
  dropped and remade cell would leave it on a cell that never ticks.
  So is a cell for a key that isn't there (a tracked miss, or `in`): a
  reader probing a dictionary for many absent keys grows its record by a
  cell each, kept for the node's life. Retiring cells waits for the
  benchmark.

### S6. A commit is pure, then applied under one hold (owner, 2026-12-13)

An update prepares first: it builds the next tree and the list of cells
whose (node, key) changed, validating as it goes, and changes nothing.
Then it applies inside a `hold`: each record moves to its new node, and
each changed cell is written. So no effect sees half an update, every
update flushes once, and inside a transaction every change is enlisted
(the records by their own participant, the cells by `write`). A recipe
that throws commits nothing.

Changed paths come from the draft's recorded writes, not a full diff: only
the nodes the recipe wrote are compared, and only at the keys that have a
cell. "Changed" is `Object.is` for leaves and a different lineage for
child nodes, so editing item 2's name reruns readers of `.name`, not
readers of `items[2]`; writing x then y then x marks nothing.

### S7. A move across containers loses identity, for now (owner, confirmed 2026-12-14, #373)

Built as recommended (the design's OQ-7). A draft placed back in its own
container (a reorder, a `splice`), or in a container rebuilt from it
(S21), keeps its lineage, and its view stays the same object. Placed
anywhere else, or a second time (by key order: the first key keeps the
lineage), it is cloned, a new node with no record, as any outside value
is: lineage needs a tree. Parent pointers, which would let a move keep its identity,
wait for store phase 4 and a scenario that needs them.

### S8. A cell's label is the path it was first read through (owner, confirmed 2026-12-14, #373)

Built as recommended (OQ-8). In a store made with a `label`, each cell's
nun channel is labeled with the store's label and the path its node was
first read through: `shop.cart.items[2].qty`, the keys cell
`shop.cart.{keys}`, an array's `shop.cart.items.length`, and a presence
cell (S20) `shop.user.email{in}`. Lineage can move
a node, so the label says where it was first read, not where it is now.
A store with no label leaves its cells unlabeled, as `signal` does.

### S9. `reader.meta.node()` is the store's commit channel (owner, confirmed 2026-12-14, #373)

Built as recommended (OQ-9). A store reader's `meta.node()` is the node of
the store's commit cell, labeled with the store's label, which ticks once
per update that changed the tree. No computation reads it in store phase 1, so
it has no listeners; the per-path `meta.nodeAt(select)`, a main
`Option<GraphNode>`, waits for store phase 5.

### Made while building store phase 1 (2026-12-13)

Each of S10 to S17 (and S18, below) is a first choice made while building,
flagged for the owner to accept or replace. S10 is the owner's; the owner
confirmed S11 to S18 as built (2026-12-14, #373).

#### S10. One sanctioned `as` asserts a node's static type (owner, 2026-12-13)

A view is a Proxy and a node a runtime clone of a `T`, which TypeScript
can't follow, so something must say "this is a `StoreView<T>`". As first
built, a private overload did it without an `as`. The owner's decision
(2026-12-13): one greppable `as` is better than an overload or a lying
type guard, which assert the same thing where no one can grep for it. So
`described<T>(value: object): T` in `src/store/kernel.ts` is
`return value as T`, with a why comment, the one place a store asserts a
type. It is the one sanctioned kind of `as` (`.claude/skills/patterns/reference.md`, "The
one sanctioned `as`"), listed in `SANCTIONED_CASTS` in
`scripts/ci/src/readiness/as-casts.ts`, whose readiness check `as-casts`
fails a new cast anywhere in package source.

#### S11. Paths start at `$`

An issue's path reads like JSONPath, from `$`: `$.cart.items[2].qty`,
`$["odd key"]`, `$[Symbol(s)]`. A cell's label (S8) replaces the `$`
with the store's label.

#### S12. The comparison walks a written node's cells

The design compares only assigned keys that have a cell. Prepare instead
compares every cell of each node the recipe wrote (a modified draft),
which gives the same marks with no per-key bookkeeping in the traps; its
cost is the written nodes' cell counts, below the copy cost of the same
nodes for arrays. Unwritten nodes are never compared.

#### S13. A view isn't frozen, and refuses `Object.freeze`

A view's target must stay extensible to report the node's keys (Proxy
invariants), so `Object.isFrozen(view)` is `false`, and `Object.freeze`,
`Object.preventExtensions` and `Object.setPrototypeOf` on a view panic
with `atum/ReaderWrite`, as every write does. Its properties report
`writable: false, configurable: true`; an array view's `length` reports
`writable: true, configurable: false`, as its shell has it.
`structuredClone` can't copy a Proxy: copy the snapshot.

#### S14. A draft refuses what would make a node not plain, at the trap or the commit

At the trap: a symbol key, a non-index key or an invalid length on an
array, an accessor or a non-enumerable, read-only or non-configurable
property through `defineProperty`, `Object.freeze` (preventing
extensions) and a prototype change, each `atum/NotPlainData`. At the
commit: a hole in an array (a recipe may leave one while it works, as
long as it is filled by the end) and a draft placed inside itself, also
`atum/NotPlainData`. Either way nothing commits.

#### S15. A view assigned into a draft copies its node

A store's own view assigned into a draft is copied from its node,
untracked, rather than through its traps (which would track inside an
effect); a view of another store goes through the traps like any
outside value. A row placed through a view loses its identity, as S7's
copies do.

#### S16. The commit cell ticks for every update that wrote

The commit cell (S9) is written once per update whose recipe wrote
anything, even when every write was undone (x, then y, then x), since the
written nodes were copied and the snapshot is a new object. No field cell
is written then.

#### S17. An update joins the realm before its recipe runs

`update` joins the open transaction before the recipe runs (P17's "realm
first"), so an update during a rollback panics with
`seshat/WriteDuringRollback` even if it would change nothing, and the
realm's rollback runs after the store's.

### Built in store phase 2: transactions (2026-12-13)

Store phase 2 needed no new mechanism, only S6's apply step: under an open
transaction each record whose node moves enlists, keyed by the record,
with a participant that puts its `current` back, and each field cell and
the commit cell enlist through `write`, as a signal's cell does. Keyed
enlistment gives one snapshot per record per transaction, and a savepoint
whose `Ok` hands its log up keeps the parent's snapshot for a record both
changed (seshat decision 4). `tests/store-transactions.test.ts` shows it
from the public API: an aborted transaction puts back the very snapshot
object, every view's data and the memos that read them, and runs no
effect; a savepoint that aborts undoes only its own update; a `batch` of
store updates and signal writes flushes once; and an update from an undo
entry fails the rollback with `seshat/WriteDuringRollback`. A memo or
effect that read the store enlists itself when marked (P17), so rollback
needs nothing store-specific beyond the records. Cells made inside a
transaction that rolls back are kept, harmlessly, since a cell holds no
value (S5).

#### S18. Under a transaction, every written node gets a record (owner, confirmed 2026-12-14, #373)

Outside a transaction only a node read through a view has a record (S5).
Inside one that is not enough: a node with no record, copied by an
update, has no lineage to roll back, so a view first read inside the
transaction would get a record for the tentative copy and, after a
rollback, keep reading the data the rollback undid (found while building
store phase 2; the scenario "a view first read inside an aborted transaction
reads the old data after" pins it). So under a transaction, prepare gives
each written node with no record a new one, registered for its base at
apply, and its move enlists like any other. The cost is one empty record
per written node, only inside transactions. A row pushed inside a
transaction that aborts has no node to go back to: its view, if one was
read, keeps the row's last data, as a view of a removed row does.

### Fixed after review (2026-12-13)

#### S19. An async recipe panics with `atum/AsyncRecipe`, and nothing commits

As first built, a recipe that returned a promise committed its writes
before the first `await` and dropped the rest: the draft was dead by
then, so the later writes rejected the promise with `atum/DraftEscaped`,
reported as an unhandled rejection. Now `update` reads what the recipe
returned, as seshat's `transact` does for `seshat/AsyncBody`: a thenable
(anything with a callable `then`, read once, a throwing getter counting
as none) panics with `atum/AsyncRecipe` before the commit, so nothing
commits. A native promise's rejection is handled first, through a
`Promise.prototype.then` captured at load, which brand-checks, so no
method of the caller's object is called.

#### S20. Listing keys tracks the keys only, and `in` tracks presence only (owner, 2026-12-13)

As first built, the `getOwnPropertyDescriptor` trap tracked the key's
value cell, and made the child's record and view, because `Object.keys`
and `for…in` ask it for each key's enumerability; so a reader listing
keys reran on any value's change. And `in` tracked the value cell, so it
reran when a value changed though its answer can't. The owner's
decision:

- **The descriptor trap tracks the keys cell** (an array's `length`
  cell), makes no child record or view, and its `value` is the
  snapshot's own value, untracked. So `Object.keys`, `for…in`,
  `Reflect.ownKeys` and `Object.getOwnPropertyDescriptors` rerun only
  when keys change. Spread, `Object.entries`, `JSON.stringify` and
  `Object.assign` still `[[Get]]` each value, so they track each key.
  A direct `Object.getOwnPropertyDescriptor(view, key).value` is
  untracked, as documented in the guide.
- **`in` tracks a presence cell** per (lineage, key), in its own map on
  the record beside the value cells. A commit writes it only when the
  key's own presence differs between the base and next node, and it is
  kept, enlisted and labeled as a value cell is (`{in}` after the path).
  On an object, `in` for a prototype-named key (`constructor`) tracks its
  own presence too, so adding the own key reruns it even though the
  answer stays `true`.

#### S21. Reassign idioms keep identity, as Immer's do (owner, 2026-12-13; rule confirmed by the owner, 2026-12-13)

As first built, `d.items = d.items.filter(...)`, `[...d.items, x]` and
`d.items.concat(...)` assigned a plain array holding this update's
drafts, which entry cloned, through the drafts' traps: every kept row
lost its lineage and view, and every reader of the list reran. The
owner's decision: such drafts are finalized in place, so kept rows keep
their lineage and views and only what changed reruns. Built so:

- **A rebuilt container continues the draft it replaces.** When a plain
  container of the same kind (array or object) is assigned over a draft,
  and holds at least one draft whose parent is that draft, entry makes it
  a draft with the replaced draft's base, a copy holding the container's
  entries (this update's drafts as they are, anything else validated and
  cloned), modified from the start. So the list keeps its lineage and its
  view; the commit compares it with its base, so only the length's and
  the moved indices' readers rerun.
- **The replaced draft's children count as the rebuilt one's:** placed in
  it, they keep their lineage, like a reorder (S7). A draft from anywhere
  else is copied, as before.
- **First placement wins, by key order,** now through a set of claimed
  bases per commit, replacing a per-draft flag: if the replaced draft is
  also placed elsewhere, whichever comes first in key order keeps the
  lineage.

Confirmed by the owner, 2026-12-13 (identity follows items, never
indexes; keyed cases go to `reconcile`): a container with no draft of the
one it replaces, an array of primitives rebuilt by spread
(`[...d.nums, 4]`), a `filter` that kept no row, or a fresh object
(`d.user = { name }`), is still a new node with a new view, so every
reader of that key reruns. Continuing the slot's lineage for any
same-kind container would cover those, but it would also follow an index
rather than an item (`[x, ...d.items]` would hand row 0's lineage to
`x`), so it waits for `reconcile` (store phase 3). Only the assigned container
continues; a plain container nested in it is cloned.

## Seams for later

- **Transactions (#345).** `src/transaction.ts` is the seshat adapter
  (`join`, the realm participant, the deferred closes and `whenSettled`); `src/flush.ts` holds only the queue and the flush, and
  knows nothing of transactions. Every write goes through one function,
  `write({ cell, value })` in `src/graph.ts`, and each cell's state is a
  plain record (`src/cell.ts`): value or cache, version, and a memo's
  sources and color, which is what its snapshot copies. The benchmark
  (phase 6) measures what exact rollback costs (seshat OQ-4).
- **nun's event graph (#344).** `src/edges.ts` is the only module that
  opens and closes edges (`subscribe`, `close`); a reader's `meta.node()`
  only reads nun's graph (P24).

## Deferred

- Phase 3, dynamic dependencies, is done through behavior (2026-12-13).
  `tests/dynamic-dependencies.test.ts` shows it from the public API: a
  switched branch stops hearing the source it dropped and hears it again
  when it switches back, a memo whose sources change between runs shows
  its reader no glitch, a shared upstream computes once per change while
  its readers swap, and a memo nothing reads stops computing until it is
  read. _2026-12-13 (#344):_ the edges are counted in the public scenarios
  too, through each reader's `meta.node().listeners()` (P24): the switched
  branch leaves the old source with no listener, and a detaching memo
  leaves its source and itself with none (`tests/shopping-cart.test.ts`).
  `src/edges.test.ts` keeps the internal orderings a scenario can't see.
- Phase 4 is done (2026-12-13): owner ordering (P25), `eagerMemo` (P26),
  and lazy detach and restart counted through nun's event graph
  (`tests/lazy-detach.test.ts`).
- Phase 5 is done (2026-12-13): a throwing memo caches `Panicked`,
  reported once, and recovers when a source changes (P27 to P31,
  `tests/memo-panics.test.ts`).
- Phase 6: `hold`, `changes`, and the benchmark that decides whether a
  lifetime-free low-level nun export is needed.
- Stores (#359), after store phases 1 and 2 (`update`, and transactions):
  `set` and `reconcile` (store phase 3), moves across containers (store
  phase 4), the access-tier reach walk and `meta.nodeAt` (store phase 5),
  thoth tracing (store phase 6), and the benchmark against a signal with
  memo selectors, cell retirement, `Map`/`Set` and opaque leaves (store
  phase 7).
- Stores: benchmark a dictionary probed for many absent keys, whose
  record keeps a cell per miss (S5), before deciding on cell retirement.
