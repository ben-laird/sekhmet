# Atum design

_Each numbered decision below is now its own hu record in
[`docs/decisions/`](../decisions/README.md), scope `atum`, listed by its new
id and, in parentheses, the id it had here. This page keeps the rest of the
old decision record: the overview, the groupings and the prose between the
decisions._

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

- [D1](../decisions/D0001-nun-stays-purely-the-events-layer.md) (O1): nun stays purely the events layer
- [D2](../decisions/D0002-push-marks-down-pull-to-validate.md) (O2): Push marks down, pull to validate
- [D3](../decisions/D0003-implicit-tracking-through-the-realm.md) (O3): Implicit tracking through the realm
- [D4](../decisions/D0004-a-panicking-effect-ends-panicked.md) (O4): A panicking effect ends `Panicked`
- [D5](../decisions/D0005-effects-flush-synchronously-unless-deferred.md) (O5): Effects flush synchronously, unless deferred
- [D6](../decisions/D0006-a-flush-is-capped-at-100-passes.md) (O6): A flush is capped at 100 passes
- [D7](../decisions/D0007-laziness-both-ways-as-two-names.md) (O7): Laziness both ways, as two names
- [D8](../decisions/D0008-owners-are-found-implicitly-through-the-realm.md) (O8): Owners are found implicitly through the realm
- [D9](../decisions/D0009-smaller-settled-points.md) (O9): Smaller settled points
- [D10](../decisions/D0010-a-signal-splits-into-a-reader-and-a-writer.md) (O10): A signal splits into a reader and a writer

## Made while prototyping (phases 1 and 2, for the owner)

- [D11](../decisions/D0011-edges-are-subscribed-as-a-source-is-first-read.md) (P1): Edges are subscribed as a source is first read
- [D12](../decisions/D0012-a-read-of-another-realm-s-cell-isn-t-detected.md) (P2): A read of another realm's cell isn't detected
- [D13](../decisions/D0013-a-runaway-flush-drops-its-queue-and-resets-the-dropped.md) (P3): A runaway flush drops its queue and resets the dropped effects
- [D14](../decisions/D0014-a-detached-memo-validates-against-a-write-clock.md) (P4): A detached memo validates against a write clock
- [D15](../decisions/D0015-an-effect-runs-at-once-inside-its-own-transaction.md) (P5): An effect runs at once, inside its own transaction
- [D16](../decisions/D0016-ended-dispatches-as-the-effect-starts-ending.md) (P6): `ended` dispatches as the effect starts ending
- [D17](../decisions/D0017-effectend-is-disposed-panicked-payload-no-effectstatus.md) (P7): `EffectEnd` is `Disposed | Panicked(payload)`; no `EffectStatus`
- [D18](../decisions/D0018-a-throwing-memo-propagates-drops-its-cache-and-retries.md) (P8): ~~A throwing memo propagates, drops its cache, and retries~~
- [D19](../decisions/D0019-the-validation-pull-runs-inside-the-effect-s-boundary.md) (P9): The validation pull runs inside the effect's boundary
- [D20](../decisions/D0020-effect-bodies-are-synchronous.md) (P10): Effect bodies are synchronous
- [D21](../decisions/D0021-root-is-detached-and-untracked.md) (P11): `root` is detached and untracked
- [D22](../decisions/D0022-the-color-is-a-string-union-internal.md) (P12): The color is a string union, internal
- [D23](../decisions/D0023-realm-is-a-struct-over-internal-state.md) (P13): `Realm` is a `Struct` over internal state
- [D24](../decisions/D0024-a-transaction-level-that-throws-still-flushes-then-rethrows.md) (P14): ~~A transaction level that throws still flushes, then rethrows~~
- [D25](../decisions/D0025-the-writer-s-update-sees-a-second-type-parameter.md) (P15): The writer's `update` sees a second type parameter
- [D26](../decisions/D0026-the-pair-is-a-signalpair-t-and-examples-keep-it-whole.md) (P16): The pair is a `SignalPair<T>`, and examples keep it whole

## Transactions (seshat's phase 6, #345)

Settled by the owner in seshat's design (2026-12-12): the adapter lives in
atum, which depends on seshat, and seshat never imports atum (OQ-3); the
realm takes an optional context and makes a private one otherwise (OQ-10);
rollback is exact, its cost accepted (OQ-4); undo entries restore directly
(seshat decision 12); a sync `transact` returns `Result`, and a panic
propagates after rollback (OQ-2). Every choice below was made while
building it (2026-12-13); the owner decided each on 2026-12-13, as marked
under its heading.

- [D27](../decisions/D0027-atum-is-a-seshat-participant-and-batch-is-a-transaction.md) (P17): atum is a seshat participant, and `batch` is a transaction
- [D28](../decisions/D0028-only-an-effect-s-first-run-joins-a-transaction-later-runs.md) (P18): Only an effect's first run joins a transaction; later runs don't
- [D29](../decisions/D0029-an-effect-made-inside-a-transaction-runs-at-once-and-a.md) (P19): An effect made inside a transaction runs at once, and a rollback disposes it
- [D30](../decisions/D0030-an-effect-disposed-inside-a-transaction-keeps-its-edges.md) (P20): An effect disposed inside a transaction keeps its edges until the outermost settles
- [D31](../decisions/D0031-the-write-clock-never-turns-back.md) (P21): The write clock never turns back
- [D32](../decisions/D0032-graph-changes-during-a-rollback-are-direct.md) (P22): Graph changes during a rollback are direct
- [D33](../decisions/D0033-a-deferred-flush-that-arrives-inside-a-transaction-joins-it.md) (P23): A deferred flush that arrives inside a transaction joins it

## nun's event graph (#344)

- [D34](../decisions/D0034-a-reader-shows-its-cell-s-node-signals-and-memos-take-a.md) (P24): A reader shows its cell's node; signals and memos take a label (owner, 2026-12-13, #344)

## Phase 4: owners and laziness (#342)

Built 2026-12-13. The owner confirmed the five choices below as built,
2026-12-13.

- [D35](../decisions/D0035-the-flush-runs-owners-first-confirmed-by-the-owner-2026-12.md) (P25): The flush runs owners first (confirmed by the owner, 2026-12-13)
- [D36](../decisions/D0036-eagermemo-is-owned-refreshed-at-the-flush-and-lazy-once.md) (P26): `eagerMemo` is owned, refreshed at the flush, and lazy once disposed (confirmed by the owner, 2026-12-13)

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

- [D37](../decisions/D0037-a-memo-caches-an-outcome-and-a-cached-panic-rethrows-the.md) (P27): A memo caches an `Outcome`, and a cached panic rethrows the same `Panic` (confirmed by the owner, 2026-12-13)
- [D38](../decisions/D0038-entering-panicked-ticks-the-version-the-very-same-panic.md) (P28): Entering `Panicked` ticks the version; the very same panic doesn't (confirmed by the owner, 2026-12-13)
- [D39](../decisions/D0039-peek-rethrows-a-cached-panic-confirmed-by-the-owner-2026-12.md) (P29): `peek()` rethrows a cached panic (confirmed by the owner, 2026-12-13)
- [D40](../decisions/D0040-a-cached-panic-stands-on-what-the-compute-read-before-it.md) (P30): A cached panic stands on what the compute read before it threw (confirmed by the owner, 2026-12-13)
- [D41](../decisions/D0041-an-eager-memo-s-refresh-at-a-flush-reports-a-panic-once-and.md) (P31): An eager memo's refresh at a flush reports a panic once, and never rethrows it (confirmed by the owner, 2026-12-13)
- [D42](../decisions/D0042-a-cycle-s-panic-is-computed-once-per-change-fixed-after.md) (P32): A cycle's panic is computed once per change (fixed after review, 2026-12-13)
- [D43](../decisions/D0043-a-cycle-nothing-outside-observes-detaches-fixed-after-review.md) (P34): A cycle nothing outside observes detaches (fixed after review, 2026-12-14)
- [D44](../decisions/D0044-an-effect-whose-body-returns-a-thenable-panics-with-atum.md) (P35): An effect whose body returns a thenable panics with `atum/AsyncEffect` (owner, 2026-12-14, #373; replaces P10)
- [D45](../decisions/D0045-a-rollback-restores-a-memo-exactly-even-a-panic-that-didn-t.md) (P33): A rollback restores a memo exactly, even a panic that didn't depend on it (owner, 2026-12-13)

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

- [D46](../decisions/D0046-a-store-splits-into-a-reader-and-a-writer-get-is-the-proxy.md) (S1): A store splits into a reader and a writer; `get()` is the proxy (owner, 2026-12-13)
- [D47](../decisions/D0047-writes-go-through-a-draft-three-writer-forms-over-one-commit.md) (S2): Writes go through a draft; three writer forms over one commit path (owner, 2026-12-13)
- [D48](../decisions/D0048-the-writer-is-invariant-storewriter-in-out-t-owner-2026-12.md) (S3): The writer is invariant: `StoreWriter<in out T>` (owner, 2026-12-13)
- [D49](../decisions/D0049-frozen-copy-on-write-nodes-cloned-on-entry-plain-data-only.md) (S4): Frozen copy-on-write nodes, cloned on entry, plain data only (owner, 2026-12-13)
- [D50](../decisions/D0050-cells-are-value-less-per-path-keyed-by-lineage-and-kept.md) (S5): Cells are value-less, per path, keyed by lineage, and kept while their node lives (owner, 2026-12-13)
- [D51](../decisions/D0051-a-commit-is-pure-then-applied-under-one-hold-owner-2026-12.md) (S6): A commit is pure, then applied under one hold (owner, 2026-12-13)
- [D52](../decisions/D0052-a-move-across-containers-loses-identity-for-now-owner.md) (S7): A move across containers loses identity, for now (owner, confirmed 2026-12-14, #373)
- [D53](../decisions/D0053-a-cell-s-label-is-the-path-it-was-first-read-through-owner.md) (S8): A cell's label is the path it was first read through (owner, confirmed 2026-12-14, #373)
- [D54](../decisions/D0054-reader-meta-node-is-the-store-s-commit-channel-owner.md) (S9): `reader.meta.node()` is the store's commit channel (owner, confirmed 2026-12-14, #373)

### Made while building store phase 1 (2026-12-13)

Each of S10 to S17 (and S18, below) is a first choice made while building,
flagged for the owner to accept or replace. S10 is the owner's; the owner
confirmed S11 to S18 as built (2026-12-14, #373).

- [D55](../decisions/D0055-one-sanctioned-as-asserts-a-node-s-static-type-owner-2026-12.md) (S10): One sanctioned `as` asserts a node's static type (owner, 2026-12-13)
- [D56](../decisions/D0056-paths-start-at.md) (S11): Paths start at `$`
- [D57](../decisions/D0057-the-comparison-walks-a-written-node-s-cells.md) (S12): The comparison walks a written node's cells
- [D58](../decisions/D0058-a-view-isn-t-frozen-and-refuses-object-freeze.md) (S13): A view isn't frozen, and refuses `Object.freeze`
- [D59](../decisions/D0059-a-draft-refuses-what-would-make-a-node-not-plain-at-the-trap.md) (S14): A draft refuses what would make a node not plain, at the trap or the commit
- [D60](../decisions/D0060-a-view-assigned-into-a-draft-copies-its-node.md) (S15): A view assigned into a draft copies its node
- [D61](../decisions/D0061-the-commit-cell-ticks-for-every-update-that-wrote.md) (S16): The commit cell ticks for every update that wrote
- [D62](../decisions/D0062-an-update-joins-the-realm-before-its-recipe-runs.md) (S17): An update joins the realm before its recipe runs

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

- [D63](../decisions/D0063-under-a-transaction-every-written-node-gets-a-record-owner.md) (S18): Under a transaction, every written node gets a record (owner, confirmed 2026-12-14, #373)

### Fixed after review (2026-12-13)

- [D64](../decisions/D0064-an-async-recipe-panics-with-atum-asyncrecipe-and-nothing.md) (S19): An async recipe panics with `atum/AsyncRecipe`, and nothing commits
- [D65](../decisions/D0065-listing-keys-tracks-the-keys-only-and-in-tracks-presence.md) (S20): Listing keys tracks the keys only, and `in` tracks presence only (owner, 2026-12-13)
- [D66](../decisions/D0066-reassign-idioms-keep-identity-as-immer-s-do-owner-2026-12-13.md) (S21): Reassign idioms keep identity, as Immer's do (owner, 2026-12-13; rule confirmed by the owner, 2026-12-13)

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
