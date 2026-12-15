---
id: D14
title: A detached memo validates against a write clock
status: accepted
date: 2026-12-12
decision-makers: []
scope: atum
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["atum P4"]
---

# D14: A detached memo validates against a write clock

Confirmed by the owner (2026-12-14, #373).

The realm counts every write that changed a signal. A rollback never
turns the count back (P21): a clock that only moves forward can only make a
detached memo revalidate, never skip a revalidation it needs. A memo
records the count when it last validated while detached (or when it detached
`Clean`), and skips the pull when no write has happened since.

