---
id: D76
title: 'An admission records its generation (owner decided, 2026-11-24)'
status: accepted
date: 2026-11-24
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
aliases: ["breaker#10"]
---

# D76: An admission records its generation (owner decided, 2026-11-24)

An `Admission` is `{ through, generation }`: `through` is `"closed"` or
`"trial"` as before, and `generation` is the machine's generation
([machine decision 13](../design/machine.md)) when the call was let through:
`machine.generation()` for a closed call, the trial transition's
`toGeneration` for the trial. `Closed` holds `{ failures, era }`, where the
**era** is the generation the breaker closed at (`0` for a new breaker).
In `Closed`, a result whose admission generation is below the era is
refused as `"earlier era"`, so a straggler from an earlier closed era never
counts in a later one; a result admitted in the current era counts, though
every counted result moves the generation past it.

- **Why the era lives in `Closed`:** every transition moves the generation,
  self-transitions included, so the generation alone can't say whether the
  breaker left `Closed` since a call was admitted; the start of the current
  closed era has to be held somewhere, and the snapshot is the breaker's
  only state. This changes the given `Closed(failures)` to
  `Closed({ failures, era })`.
- **How the era is found:** a successful trial closes the breaker at the
  closing transition's own generation, read from the handler's arrival
  ([decision 11](D0077-the-trial-closes-at-the-generation-its-handler-sees-owner.md)).
- **Alternative:** the breaker's own era counter in `Closed`, not tied to
  the machine. It works, but the owner chose the machine's generation.
- **Pinned** in `src/breaker.test.ts` ("a call let through in an earlier
  closed era doesn't count in a later one"), which fails with the era
  check removed.

