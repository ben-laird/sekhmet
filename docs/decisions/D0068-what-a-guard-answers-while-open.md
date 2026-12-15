---
id: D68
title: What a guard answers while open
status: accepted
date: 2026-11-21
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
aliases: ["breaker#2"]
---

# D68: What a guard answers while open

A call the breaker turns away never runs. `whenOpen(turnaway)` decides:

- **`FailedOpen(residue)`:** the guard settles `Ok(residue)`, a stand-in (a
  cache, a default), so the caller goes on without the dependency.
- **`FailedClosed(details)`:** the guard settles `Err(Blocked(details))`.

`GuardError<E, C>` keeps the two failures apart: `Failed(error)` when the
call ran and its recovery failed, `Blocked(details)` when it was turned
away.

- **Alternative for `FailedOpen`:** let the call through to the dependency
  anyway (a "shadow" breaker that only observes). It fits "failed open"
  literally, but defeats the breaker's purpose; it could come later as a
  separate mode.
- **Alternative for the error:** a plain union `E | Blocked<C>`; the enum
  keeps a `match` exhaustive and needs no `instanceof`.

