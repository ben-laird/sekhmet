---
id: D10
title: A signal splits into a reader and a writer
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
aliases: ["atum O10"]
---

# D10: A signal splits into a reader and a writer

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

