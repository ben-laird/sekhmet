---
id: D206
title: Internals leave the public paths (D9's intent)
status: accepted
date: 2026-12-08
decision-makers: []
scope: nun
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["nun R9"]
---

# D206: Internals leave the public paths (D9's intent)

D9 hid a receiver's way to its node behind symbols, but its param types
stayed exported, naming symbols nobody outside could import. Now:

- `ReceiverParams`, `Observer` and `Detach` aren't exported from any path
  (an observer is the function `subscribe` takes). _(R32 exports
  `ReceiverParams` again: it is one sealed box, naming only `sealed` and
  `Sealed`.)_
- `toMainSignal` is internal to main's `core.ts`, and `./ending/convert`
  is gone (R7).
- The `Receiver` constructor (inherited from `Struct`) and the
  `Subscription` constructor stay public in JavaScript but are documented
  as internal: a receiver comes from `channel`, a combinator or
  `operator`, a subscription from `subscribe`. The `Sender` constructor
  stays public by design: a sender over your own `deliver` is a write view
  of your own sink, and takes its `audience` from what it delivers into
  (R13).
- The `"~types"` phantoms of `Receiver` and `Signal` are gone (R6).

