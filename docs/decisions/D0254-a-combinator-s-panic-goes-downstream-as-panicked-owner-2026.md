---
id: D254
title: 'A combinator''s panic goes downstream as `Panicked` (owner, 2026-11-24)'
status: superseded
date: 2026-11-24
decision-makers: []
scope: nun
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: [D188]
amends: []
amended_by: []
tags: []
aliases: ["nun P21"]
---

# D254: A combinator's panic goes downstream as `Panicked` (owner, 2026-11-24)

_Superseded in part by D1 (2026-12-08): the `Panicked` is `Outcome`'s._

_Owner-decided._ The prototype first ended a combinator's output with
`Closed({ by: "sender" })` when its callback threw. The owner added a
terminal `Panicked(payload: unknown)` variant to `Signal`:
`Next | Done | Failed(E) | Closed | Panicked`, Option-style, with its
constructor, `isPanicked`, `isPanickedAnd`, the `panicked` accessor and the
`expectPanicked`/`unwrapPanicked` unwraps. It holds no `E`: a panic is a bug,
never an expected failure.

- **A combinator whose callback throws** (a `map` mapping, a `filter`
  predicate) reports the panic once, stops hearing its source, and delivers
  `Panicked(payload)` to its own subscribers. The source and its other
  subscribers flow on, and the output receiver stays alive.
- **`merge`** (prototype choice; _a marker inside P21, which D1
  superseded in part; settled by D8, owner 2026-12-14, #373_): an arm's `Panicked` ends
  the merge at once and unsubscribes the other arms, as `Failed` does.
- **`debounce`** (prototype choice; _a marker inside P21, which D1
  superseded in part; settled by D8, owner 2026-12-14, #373_): `Panicked` drops a
  waiting value and passes at once, as `Failed` does.
- **`map`, `filter` and `stamp`** pass a `Panicked` through untouched, like
  every terminal.
- **One name for one concept** (prototype choice, flagged): a subscription a
  panic ends, whether a bug upstream (a `Panicked` signal reached it) or
  its own observer threw, reads `Ended(Panicked(payload))`. The
  subscription status no longer has a `Panicked` variant of its own. The
  cost: the status no longer says _whose_ bug it was. The panic hook saw
  both, and an observer that hears a `Panicked` signal knows it came from
  upstream. The alternative keeps the two apart, with a status variant
  under another name (`ObserverPanicked`).

