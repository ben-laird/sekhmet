---
id: D188
title: 'A stream ends with an `Outcome` (supersedes P2, P21)'
status: accepted
date: 2026-12-08
decision-makers: []
scope: nun
issues: []
changes: []
resolves: []
supersedes: [D235, D243, D254]
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["nun D1"]
---

# D188: A stream ends with an `Outcome` (supersedes P2, P21)

`Signal<T, R = Ending> = Next(T) | Ended(Outcome<R>)`, with `Ending` a new
enum, `Done | Closed(closing)`, structured like `Option` (main/mini).
`Ok(Ending)` means neither the producer nor a callback failed; a `Closed`
sits in `Ok` because the receiver still decides what it means (decision 4).
`Outcome`'s `Panicked` replaces Signal's own, and Signal's `Terminal` type
and its runtime invariant are gone. `SubscriptionStatus` is
`Active | Ended(Outcome) | Unsubscribed`. In main, `Signal` and
`SubscriptionStatus` hold main `Outcome`s and `Ending`s. (They also had a
hand-written `.match()`; R4 removed it.)

