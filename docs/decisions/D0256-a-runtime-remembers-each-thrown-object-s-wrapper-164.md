---
id: D256
title: 'A runtime remembers each thrown object''s wrapper (#164)'
status: accepted
date: 2026-11-30
decision-makers: []
scope: panic
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["panic#2"]
---

# D256: A runtime remembers each thrown object's wrapper (#164)

_Decided by the owner on 2026-11-30, in review of decision 1._

A runtime keeps a `WeakMap` from each object or function one of its boundaries
catches raw (or `resumeUnwind` is given) to its wrapper, and reuses it.

- **Why:** one failure seen raw by several boundaries is reported once again,
  as it was before wrappers. Without it, a cached rejection awaited by five
  boundaries was reported five times, and so was one rejected promise given to
  two boundaries (twice), an aborted signal's reason thrown by four workers
  (four times) and a raw error rethrown after being caught (twice).
- **Primitives get a fresh wrapper each time**: they can't be keys, and equal
  ones are different throws.
- **Accepted cost:** one shared object thrown for two failures is reported
  once, as before wrappers. The wrapper is the first throw's: its id,
  timestamp, message and stack stay as they were, even if the object has
  changed since. One raw value keeps its first wrapper, and so its name.
- **Lifetime is an accepted exception.** It names a throw (`CleanupFailed`)
  with `asPanic` before the boundary sees the raw value, so the runtime never
  remembers it: one rejection behind two cleanups is two panics, where it was
  one report before wrappers.
- **The map is the runtime's**, with no module-level state, so two runtimes
  that each catch a value raw wrap it separately, and each reports it once.
- **Two runtimes are the second exception.** A runtime doesn't index another
  runtime's wrappers by their `cause`. If A catches a value raw, B catches A's
  wrapper and B then catches the value raw, B reports two panics. Reading the
  `cause` of every `Panic` would mistake a typed cause, or an `asPanic` under a
  name, for a wrapper of the boundary's.
- **The map is read again after wrapping.** Wrapping reads the value, whose
  getter may throw it into the same runtime. Without the second read the outer
  wrapper replaced the inner one, and the one object was reported twice.
- **It leaks nothing.** An entry's value reaches its key through `cause`, but a
  `WeakMap` entry is an ephemeron: the value is held only while the key is
  reachable some other way. Checked on 2026-11-30 with forced collections on
  V8 (Deno) and JavaScriptCore (Bun): with the runtime still alive, every
  value and wrapper that nothing else held was collected. It isn't in the
  suite, which can't force a collection on every runtime.

