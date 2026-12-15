---
id: D245
title: '`merge`''s terminals (owner, 2026-11-24)'
status: accepted
date: 2026-11-24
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
aliases: ["nun P12"]
---

# D245: `merge`'s terminals (owner, 2026-11-24)

_Confirmed and extended by D8 (2026-12-08)._

Merge is a sum, so values need no policy. Its terminals do:

- **`Done` or `Closed` from an arm retires that arm.** The merge ends when
  its last arm does, with that arm's terminal as is, so `Closed`'s `by` is
  never lost (the sketch collapsed it into `Done`).
- **`Failed` from an arm ends the merge at once,** and the merge stops
  hearing its other arms (the sketch did the first, and kept hearing).
- **`Panicked` from an arm does the same** (P21).

_Owner-decided:_ keep it. The first `Failed` ends the merge at once and
unsubscribes the other arms.

