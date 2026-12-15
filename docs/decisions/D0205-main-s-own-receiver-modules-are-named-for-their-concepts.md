---
id: D205
title: Main's own receiver modules are named for their concepts
status: accepted
date: 2026-12-08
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
aliases: ["nun R8"]
---

# D205: Main's own receiver modules are named for their concepts

`@sekhmet/nun/receiver/edge` named a mechanism, and main's `operator` and
`stamp` were reachable only from it and the root. `./receiver` is now a
hand-written barrel (`src/receiver/main/mod.ts`) over the generated
`Receiver` (`receiver.ts`) and main's hand-written modules, named as mini's
are: `core.ts` (`subscribe`, `values`, `Values`), `fail-fast.ts`,
`operator.ts` and `envelope.ts` (`stamp`). The `Receiver` borrows
`subscribe`, `values` and `failFast` from them. `./receiver/edge` is gone,
with no alias.

