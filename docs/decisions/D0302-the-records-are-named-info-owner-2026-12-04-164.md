---
id: D302
title: 'The records are named `…Info` (owner, 2026-12-04, #164)'
status: accepted
date: 2026-12-04
decision-makers: []
scope: workflow
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["workflow#4"]
---

# D302: The records are named `…Info` (owner, 2026-12-04, #164)

`TodoCause`, `UnimplementedCause`, `UnreachableCause` and `InvariantCause`
are renamed `TodoInfo`, `UnimplementedInfo`, `UnreachableInfo` and
`InvariantInfo`, with the same shapes and no aliases (pre-1.0). The info
accessors ([decision 8](D0306-info-accessors-replace-the-guards-owner-2026-12-13-346.md))
hand out a `TodoInfo` and so on in a main `Option`.

- **Why:** since decision 1, the panic's cause is the issue, and the record is
  the issue's value. A name ending in `Cause` said the record was the cause,
  which it no longer is; `Info` says it is the facts the issue holds.

