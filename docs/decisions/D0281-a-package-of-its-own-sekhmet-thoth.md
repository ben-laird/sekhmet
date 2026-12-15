---
id: D281
title: 'A package of its own: `@sekhmet/thoth`'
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
aliases: ["thoth T1"]
---

# D281: A package of its own: `@sekhmet/thoth`

_Decided by the owner on 2026-12-13 (#356, design question 9)._

- **The name:** Thoth, the god of writing and record-keeping, Seshat's
  counterpart. The alternatives were `wadjet` (the watching eye) and
  `anubis` (the judge).
- **A prototype:** `"publish": false`, depending on `@sekhmet/nun`, and on
  `@sekhmet/atum` once atum emits events (phase 4).
- **No module-level mutable state:** a recorder's log, span stack and ids
  live in the value `tracing()` returns. Its `src` is in readiness's
  `STATELESS_ROOTS`, beside nun's and atum's.
- **nun and atum only call; they never hold the log.** They define the
  protocol they call (nun's `Tracer`, in `@sekhmet/nun/trace`), and thoth
  implements it. No package below nun is needed.

