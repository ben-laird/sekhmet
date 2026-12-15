---
id: D17
title: '`EffectEnd` is `Disposed | Panicked(payload)`; no `EffectStatus`'
status: accepted
date: 2026-12-12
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
aliases: ["atum P7"]
---

# D17: `EffectEnd` is `Disposed | Panicked(payload)`; no `EffectStatus`

Confirmed by the owner (2026-12-14, #373).

`EffectEnd` is structured like `Option`, main/mini, at
`@sekhmet/atum/effect-end`. The design's `EffectStatus` isn't built:
`ended.poll()` already says whether an effect is alive (`Pending`) or how
it ended. The root leaves out the constructors, since `Panicked` is also an
`Outcome`'s.

