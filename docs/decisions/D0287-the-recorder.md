---
id: D287
title: The recorder
status: accepted
date: 2026-12-14
decision-makers: []
scope: thoth
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["thoth T7"]
---

# D287: The recorder

_Built 2026-12-13 (#356, phase 1)._

- **`tracing({ panics, keep?, scheduler? })` returns `{ tracer, trace }`** (T5). The
  `tracer` is a frozen object of `open`, `fact`, `begin`, `end` and
  `identify`; the `trace` a frozen object of `events()`, `mark(label)`,
  `since(mark)`, `receiver()` (T8) and `idOf(handle)` (T9). Neither is a
  `Struct`, so neither has params to reach.
- **Ids are dense from 1, per recorder** (T5): events in one sequence,
  subjects in another, both in timeline order.
- **`parent` is the innermost open span** as the event is recorded; a
  span's end has the same parent as its begin. `begin` pushes the span on
  the recorder's stack and `end` pops it; nun calls `end` in a `finally`,
  `aborted` when its work threw (nun R31, amended after the phase 0-3
  review: the protocol's `span({ run })` handed the tracer nun's work).
  An `end` that names a span other than the innermost open one panics
  with `thoth/NotInnermostSpan` and records nothing, so a caller holding
  the public `tracer` can't unbalance the stack nun's spans nest on.
  _Confirmed by the owner (2026-12-14, #373)._
- **`keep`** drops the oldest events past it (T5's ring buffer); a `keep`
  that is not a whole number of at least 1 panics with
  `thoth/InvalidKeep`, as nun's bounds do (nun R25). It is a real ring
  of `keep` slots, so recording past the limit costs O(1) per event
  (the first build shifted the log, O(`keep`) each); `events()` copies
  it out oldest first.
- **`since(mark)`** is every event after the one with that id, whatever
  its kind, so it slices on any event, a `Mark` most often.

