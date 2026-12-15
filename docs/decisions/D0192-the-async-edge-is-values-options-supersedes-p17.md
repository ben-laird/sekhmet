---
id: D192
title: The async edge is `values(options)` (supersedes P17)
status: accepted
date: 2026-12-08
decision-makers: []
scope: nun
issues: []
changes: []
resolves: []
supersedes: [D250]
superseded_by: []
amends: []
amended_by: [D212]
tags: []
aliases: ["nun D5"]
---

# D192: The async edge is `values(options)` (supersedes P17)

`values()` yields bare values, and the iterator carries `ended`, a `Vow` of
the stream's end `Outcome`, so nothing is lost and nothing needs to throw.

- A `Panicked` end rejects the loop with its payload, once the values before
  it are read: a panic must not vanish when nobody reads `ended`.
- The options follow `ReadableStream.values({ preventCancel })`:
  `rejectErr` also rejects on an `Err` end (`failFast`'s `Ok(Err(error))`),
  with the error itself; `preventCancel` keeps the subscription after a
  `break`, so `ended` still settles. Without it, a break leaves `ended`
  pending. _Amended by R15 (2026-12-09):_ with `preventCancel`, a break
  pauses the iterator and the next loop resumes it; without it, `ended`
  stays pending only if the end hadn't arrived before the break.
- `Receiver[Symbol.asyncIterator]` is `values()` with the defaults, in
  main too (R7).
- Main's `values` is hand-written and borrowed as the method: its `ended`
  is a main `Vow` of a main `Outcome`. It subscribes when called, not when
  the loop starts.

