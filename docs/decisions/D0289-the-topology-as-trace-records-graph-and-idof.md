---
id: D289
title: The topology as trace records; `graph` and `idOf`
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
aliases: ["thoth T9"]
---

# D289: The topology as trace records; `graph` and `idOf`

_Built 2026-12-13 (#356, phase 3): #344's deferred option C, a live
topology stream, as trace records; confirmed by the owner (2026-12-14, #373)._

- **nun emits where its kernel records a link** (nun R31, amended): a
  node opens with `Opened`; as an operator's observer attaches to a
  traced node, the node records `Linked({ from, to })`, from itself to
  the operator's output, and `Unlinked` as it detaches; a node records
  `Finished({ node })` once it has ended and released its last observer.
  A link is recorded only when both nodes report to the same tracer:
  ids from another recorder would mean nothing here (T5's several
  recorders).
- **`graph(events)`** (`@sekhmet/thoth/graph`) folds `Opened`, `Linked`,
  `Unlinked` and `Finished` into a `TraceGraph`: every node opened
  (`{ id, label?, finished }`), in order, and the links live at the end
  (`{ from, to }`, one per link, as nun's `snapshot` spells them). It is
  pure over the events it is given, so a slice gives the graph as it was
  then, and it holds no handle. atum's `Sources`, values and the design's
  `at?` option wait for phases 4 and 7.
- **`trace.idOf(handle)`** names a nun graph handle, of either form, by
  its node's subject id, as a main `Option` (`None` for a node this
  recorder doesn't trace). The recorder keeps a private `WeakMap` from
  handle to id, in the value `tracing()` returns.
- **How the recorder learns a handle: `Tracer.identify`.** A node builds
  each handle the first time it is asked for (nun R27), so nun calls the
  tracer's optional `identify({ subject, handle })` as it builds one. A
  handle is a representation (nun R27), so handing it to a tracer grants
  nothing (T3). _Not settled by the decisions_, which named only `open`,
  `fact` and `span`: the alternatives were handle getters passed to
  `open` (which the recorder would call for every node on each `idOf`,
  building handles nobody asked for), or a lookup through nun internals
  (a module-level map, which nun's stateless rule forbids, or a symbol on
  the handle, which T3 forbids on inspection outputs). `identify` is
  optional, so a tracer that never maps handles leaves it out. Confirmed
  by the owner (2026-12-14, #373).
- **`identify` is open to anyone holding the `tracer`** (write side,
  accepted): the `tracer` `tracing()` returns is public, so a caller can
  call `identify` with a handle and a false subject id and poison
  `idOf`, as it can call `fact` with false records. The trace records
  what its writers tell it; T3 keeps the read side, not the write side,
  free of access.
