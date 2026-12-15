---
id: D236
title: 'Typed errors: `Signal<T, E>` (owner, 2026-11-24)'
status: superseded
date: 2026-11-24
decision-makers: []
scope: nun
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: [D189]
amends: []
amended_by: []
tags: []
aliases: ["nun P3"]
---

# D236: Typed errors: `Signal<T, E>` (owner, 2026-11-24)

_Superseded by D2 and D7 (2026-12-08)._

_Owner-decided._ The prototype first held `unknown` in `Failed`. The owner
chose typed errors: `Signal<T, E>` with `Failed(error: E)`, carried by every
view and combinator.

- **The types:** `Signal<out T, out E>`, `Terminal<E>`,
  `SubscriptionStatus<out E>`, `Subscription<out E>`, `Sender<in T, in E>`,
  `Receiver<out T, out E>` and `Channel<T, E>`.
- **Defaults (prototype choice; _a marker inside P3, which D2 and D7
  superseded; moot, owner 2026-12-14, #373: no stream type has an `E`
  since D2 and D7_):** `E = never` everywhere a
  type or `channel` names it, so `channel<number>()` is a stream that can't
  fail: its `Failed` arm is never reached, and `sender.fail(…)` doesn't
  compile. The constructors infer it: `Failed(error)` takes `E` from its
  argument (defaulting to `unknown` when given explicit value types only),
  and `Next`, `Done` and `Closed` default it to `never`, which fits any
  error type.
- **Combinators carry `E`:** `map`, `filter`, `debounce`, `let` and `unwrap`
  keep it; `merge` unions its arms' (`Receiver<T | U, E | F>`); `stamp`
  takes it as a second type argument, defaulting to `never`
  (`stamp<Query, HttpError>({ scheduler })`), since its curried form can't
  infer it.
- **A sender's refusals erase `E`** (accepted by the owner, 2026-11-24): `send`, `done` and `fail` return
  `Result<void, Terminal<unknown>>` (see P7), since a `Terminal<E>` in a
  return would make `Sender` covariant in `E`.
- **A subscription's lifetime erases `E`** (accepted by the owner,
  2026-11-24) in its cause
  (`Lifetime<undefined, SubscriptionStatus<unknown>>`), since `Lifetime` is
  invariant in its cause and a `Subscription` should be covariant. Ending
  that lifetime from outside unsubscribes it, whatever the cause.

