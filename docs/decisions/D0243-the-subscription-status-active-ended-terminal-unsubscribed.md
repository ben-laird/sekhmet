---
id: D243
title: 'The subscription status: `Active | Ended(terminal) | Unsubscribed`'
status: superseded
date: 2026-12-08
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
aliases: ["nun P10"]
---

# D243: The subscription status: `Active | Ended(terminal) | Unsubscribed`

_Superseded by D1 and D4 (2026-12-08): `Ended` holds an `Outcome`._

It is an Option-style enum (#110) and leads the stream: the subscription ends
before its observer hears the terminal. `Ended` takes any `Signal<never, E>`
and holds it as a `Terminal<E>`, panicking on a `Next` (which no
`Signal<never, E>` can be without a cast). Closing a subscription delivers
nothing to its own observer; its subscriber already knows.

For a short while the status had a `Panicked(payload)` variant of its own,
for an observer that threw (P11). Once `Signal` gained `Panicked` (P21),
that was two names for one concept, so it was folded into
`Ended(Panicked(payload))` (see P21).

