---
id: D209
title: '`subscribe`''s observer is handed its subscription (owner, 2026-12-09, #332)'
status: accepted
date: 2026-12-09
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
aliases: ["nun R12"]
---

# D209: `subscribe`'s observer is handed its subscription (owner, 2026-12-09, #332)

An observer could close its own subscription, to hear one message say,
only through the `const` that `subscribe` returns. On a receiver whose
stream already ended, the observer hears the end during `subscribe`, before
that `const` is assigned, so an observer that touched it threw a
`ReferenceError` (temporal dead zone), which the panic hook reported.

- **The observer is `(signal, subscription) => void`.** Mini hands it the
  mini `Subscription`, main the main one, so each form hands out its own
  values. It is the same subscription `subscribe` returns. An observer
  written as `(signal) => …` is still one.
- **The subscription exists before the observer is attached.** `attach`
  builds it, then attaches the observer to the node, so an end heard
  during `subscribe` reaches an observer that can read it (`Ended`).
  Detaching is deferred on its lifetime after the attach returns; an end
  heard during the attach has already ended that lifetime, and a cleanup
  deferred on an ended lifetime runs at once. Main's `subscribe` builds
  its main `Subscription` once, at the first signal or on return,
  whichever comes first.
- **Two positional parameters, not `({ signal, subscription })`.** Object
  parameters exist so that a call site never shows a lone positional
  argument with nothing naming it. Here nun makes the call and the caller
  writes the callback, naming both parameters where it does, so that
  reason doesn't apply, and `(signal) =>` observers keep working
  unchanged.
- **Only `subscribe` changes.** An operator's observer keeps one parameter:
  its output's lifetime drives it, and its sink is how it ends.

