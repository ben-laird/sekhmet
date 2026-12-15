---
id: D37
title: 'A memo caches an `Outcome`, and a cached panic rethrows the same `Panic` (confirmed by the owner, 2026-12-13)'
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
aliases: ["atum P27"]
---

# D37: A memo caches an `Outcome`, and a cached panic rethrows the same `Panic` (confirmed by the owner, 2026-12-13)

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

