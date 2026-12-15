---
id: D224
title: 'The root exports classes, not variant constructors (owner, 2026-12-08)'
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
aliases: ["nun R10"]
---

# D224: The root exports classes, not variant constructors (owner, 2026-12-08)

`@sekhmet/nun` exports `channel`, the classes (`Ending`, `Signal`,
`SubscriptionStatus`, `Receiver`, `Sender`, `Subscription`, the
schedulers), the functions and the types, but no variant constructors, as
`@sekhmet/lifetime`'s root does for the same clash: `Ended` is both a
`Signal`'s and a `SubscriptionStatus`'s. Exporting the constructors whose
names didn't clash (`Next`, `Done`, `Closed`, `Active`, `Unsubscribed`)
left one out for no reason a reader could see. Constructors come from
their feature paths: `@sekhmet/nun/signal`, `@sekhmet/nun/ending` and
`@sekhmet/nun/status`.

