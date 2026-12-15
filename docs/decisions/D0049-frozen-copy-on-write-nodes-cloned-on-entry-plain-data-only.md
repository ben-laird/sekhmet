---
id: D49
title: 'Frozen copy-on-write nodes, cloned on entry, plain data only (owner, 2026-12-13)'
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
aliases: ["atum S4"]
---

# D49: Frozen copy-on-write nodes, cloned on entry, plain data only (owner, 2026-12-13)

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

