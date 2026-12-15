---
id: D169
title: 'The table: per-state rows, keyed by state kind × event kind'
status: accepted
date: 2026-11-21
decision-makers: []
scope: machine
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["machine#2"]
---

# D169: The table: per-state rows, keyed by state kind × event kind

`Table<M>` is `{ [state kind]: { [accepted event kind]: Handler } }`. Every
state kind must have a row, and a row has exactly the handlers its `A` entry
names: a missing or an extra handler is a type error. A handler gets an
`Arrival`, the snapshot and the event each narrowed to the handler's kinds
(and, since [decision 14](D0181-handlers-see-the-generation-owner-decided-2026-11-24.md), the generation),
and returns `Result<State, Refusal>`, sync or as a promise.

- **Narrowed types are intersections.** `StateOf<M, K>` is
  `Enum<S & SomeVariant<K>>`, not `Enum<Isolate<S, K>>`. TypeScript can't
  relate `Extract` across kinds in generic code, so with `Isolate` a handler
  written for every state (`Arrival<M, StateKind<M>, J>`) didn't fit a single
  state's row; with the intersection it does (the slot and switch examples
  share one handler per event).
- **Alternative:** one function `(state, event) => Result<S, Invalid>`. It is
  simpler to write, but the types cannot say which events a state accepts,
  so `sendFrom` (decision 6) and `Terminal<M>` would be impossible, and every
  handler would re-`match` its own state and event.
- **Alternative:** a handler returns the next state directly, and a guard
  refusal is not modeled. The breaker needs refusals (a second trial in
  HalfOpen), so the `Ok` wrapping stays.

