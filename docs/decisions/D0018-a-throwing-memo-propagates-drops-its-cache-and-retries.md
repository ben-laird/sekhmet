---
id: D18
title: '~~A throwing memo propagates, drops its cache, and retries~~'
status: accepted
date: 2026-12-12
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
aliases: ["atum P8"]
---

# D18: ~~A throwing memo propagates, drops its cache, and retries~~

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

