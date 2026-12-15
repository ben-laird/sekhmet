---
id: D283
title: Two tiers of access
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
aliases: ["thoth T3"]
---

# D283: Two tiers of access

_Decided by the owner on 2026-12-13 (#356, design question 10; #357)._

- **The ordinary API never grants access.** Nothing a tracer is handed,
  and nothing reachable from a trace event or the trace's read side, is a
  node, view, subscription, observer, transaction or internal key. The
  protocol's arguments are plain data, ids and graph handles (which are
  representations, nun R27).
- **`getStructParams` and symbol keys are a documented break-glass,** like
  Rust's `unsafe`: a receiver's params hold its tracer under an internal
  symbol key, which a caller can reach that way, and the docs say so.
  _Superseded by nun R32 (2026-12-13, #357): a receiver's params are one
  sealed box, and nothing a user holds reaches its tracer; primordials
  decision 3 retires break-glass access to tier-3 state._
- **Inspection outputs have no break-glass at all.** A trace event, and
  everything reachable from one, is plain data and enums of plain data; a
  handle stays nun's frozen object of closures. _Amended after the phase
  0-3 review (2026-12-13):_ an event was frozen but its record wasn't, so
  `getStructParams` reached the record's params and rewrote a label in
  both `events()` and `graph()`. The recorder now freezes each record all
  the way down as it records it (the record, its params, its variant
  tuple and its payload), so not even the break-glass changes a trace.
- **The tracer goes into nun's nodes under an internal key,** passed
  through `channel({ tracer })` and inherited by operators. _(Since nun
  R32 it sits in each receiver's sealed kernel, and phase 2 of #357 moves
  it further.)_
- **The protocol holds no work and no break-glass** (owner, #357, after
  the phase 0-3 review): nun calls `begin` and `end` around work it does
  itself, so a tracer is handed nothing it can call into nun (nun R31).
- **A tracer can't break what it watches** (owner, 2026-12-13): nun
  finishes its own state change whatever the tracer does; a throwing
  tracer is reported through the node's `panics` as `nun/TracerThrew`,
  and nun carries on, as it does past a throwing observer, still calling
  the tracer after (nun R31).

