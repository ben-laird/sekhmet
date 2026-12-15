---
id: D82
title: 'A report that panics releases the trial (owner decided, 2026-11-29)'
status: accepted
date: 2026-11-29
decision-makers: []
scope: breaker
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["breaker#16"]
---

# D82: A report that panics releases the trial (owner decided, 2026-11-29)

A guarded call reports its result to the machine, and the handler that
takes the report may read the clock or a rule (`HalfOpen`'s `failure`
reopens at `clock()`; `Closed`'s `failure` asks `trips`). If one throws,
the machine reports the panic once and settles that send `Panicked`,
leaving its state as it was. The guard used to drop the report's send, so
a panicking trial kept its slot: the breaker stayed `HalfOpen(1)` and
turned every later call away as `"trial in flight"`, against decision 5.

- **The guard reads the report's outcome.** A `Panicked` report settles
  the guarded call `Panicked` with the same payload, passed through and
  never reported again. When the call itself panicked, its own panic is
  the one it settles with. The guard stays synchronous for a synchronous
  recovery (decision 6).
- **`release(admitted)` frees the slot.** On a `Panicked` report the guard
  sends `release`, a fifth `BreakerEvent` variant whose handler reads
  neither the clock nor a rule, so it can't panic the same way. `HalfOpen`
  takes a trial's release and goes to `HalfOpen(0)`, so the next call runs
  as the trial. Its refusal of a closed call's release (`"not the trial"`)
  is defensive: a closed call's report only panics in `Closed`, so that
  release never reaches `HalfOpen`.
- **`release` is unhandled in `Closed`** (owner decided, 2026-11-29): the
  send comes back `Unhandled`, and the failure count and the generation
  stay as they were, with no second `trips` call. A release in `Closed`
  has nothing to free, and the failure whose report panicked isn't
  counted.
- **Not chosen:** a trial lease (`HalfOpen({ trials, since })`, reclaiming
  a trial that hasn't reported in time), which would also cover a guarded
  recovery that never settles. That still holds its slot.
- **Pinned** in `src/breaker.test.ts` ("a trial whose report panics
  settles Panicked and releases its slot", "a closed call whose trip rule
  panics settles Panicked and leaves the count", "an async trial that
  panicked keeps its own panic when its report panics too", "an async
  trial that failed settles with its report's panic").

