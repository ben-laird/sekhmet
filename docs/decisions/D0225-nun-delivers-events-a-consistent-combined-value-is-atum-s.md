---
id: D225
title: 'nun delivers events; a consistent combined value is atum''s (owner, 2026-12-12, #113)'
status: accepted
date: 2026-12-12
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
aliases: ["nun R26"]
---

# D225: nun delivers events; a consistent combined value is atum's (owner, 2026-12-12, #113)

nun promises that every event is delivered, in order, depth-first. It
doesn't promise that a value combined from several streams is consistent.
Take a diamond: one send into a source, two `map`s of it, merged. That
delivers two events, `f(x)` then `g(x)`, and both really happened, so
nothing is wrong. Inconsistency appears only when a consumer folds the arms
into "the latest pair" by hand: between the two deliveries it holds a pair
that never existed, such as `20,100` when the source went from 1 to 2. The
reactive literature calls that a _glitch_, a term from FrTime (Cooper and
Krishnamurthi, 2006). It names a property of combined state, not a bug in
event delivery.

A current value combined from several sources is state, and state is
`@sekhmet/atum`'s: keep each stream's latest value in a signal, combine the
signals in a `memo`, and react in an effect. atum's phase 6 adds `hold` (a
stream into a signal) and `changes` (a signal back into a stream). atum settles each
change before any effect runs (its push-marks, pull-values pass, decision
O2), so nothing sees half of it.

- No `combineLatest` in nun. "The latest of each" is a cell, and nun has no
  cells (owner, 2026-12-12: no pullable cell in nun). `zip`, which pairs the
  nth value of each stream, stays deferred: it is about events, not state,
  so it needs no consistency policy.
- No rank-ordered delivery in nun's kernel. It would replace the per-node
  trampoline, make `merge` say what two arms firing in one pass mean (Sodium
  makes merge take a combining function), and make the timed operators know
  where a pass ends. atum would gain nothing, since it carries only change
  marks through nun.
- If simultaneous events are ever needed, the route is seshat's held-sender
  adapter (#345, phase 5): sends grouped in one transaction arrive together
  at commit. Build it only when a scenario needs it.
- Docs describe what each package promises in plain words first, and name
  the term once, with its definition, for readers searching for it. The
  combinators guide's "How to combine the latest values of several streams"
  sends readers to atum.

