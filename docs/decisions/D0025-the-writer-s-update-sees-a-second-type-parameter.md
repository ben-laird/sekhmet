---
id: D25
title: The writer's `update` sees a second type parameter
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
aliases: ["atum P15"]
---

# D25: The writer's `update` sees a second type parameter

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

