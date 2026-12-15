---
id: D36
title: '`eagerMemo` is owned, refreshed at the flush, and lazy once disposed (confirmed by the owner, 2026-12-13)'
status: accepted
date: 2026-12-13
decision-makers: []
scope: atum
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["atum P26"]
---

# D36: `eagerMemo` is owned, refreshed at the flush, and lazy once disposed (confirmed by the owner, 2026-12-13)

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

