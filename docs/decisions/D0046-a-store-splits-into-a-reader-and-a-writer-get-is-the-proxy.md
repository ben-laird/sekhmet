---
id: D46
title: 'A store splits into a reader and a writer; `get()` is the proxy (owner, 2026-12-13)'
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
aliases: ["atum S1"]
---

# D46: A store splits into a reader and a writer; `get()` is the proxy (owner, 2026-12-13)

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

