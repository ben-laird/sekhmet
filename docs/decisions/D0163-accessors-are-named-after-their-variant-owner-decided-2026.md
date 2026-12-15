---
id: D163
title: 'Accessors are named after their variant (owner decided, 2026-11-30)'
status: accepted
date: 2026-11-30
decision-makers: []
scope: lifetime
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["lifetime#2"]
---

# D163: Accessors are named after their variant (owner decided, 2026-11-30)

Each accessor is named after the variant it reads, as effect's and job's
are, following `Result`'s `ok`/`err`: `Phase`'s are `alive`, `ending`
and `ended`; `Registration`'s `registered` and `afterEnd`; `SetupEnd`'s
`ended` and `initPanicked`. The payload-named ones are gone, with no
aliases (pre-1.0).

- **Why:** one convention across the packages, and a name that says which
  variant the `Some` comes from. The payload names also read as actions
  (`registration.unregister()` returned the function instead of calling
  it) or shadowed a well-known one (`setupEnd.panic()`).
- **Pinned** in each feature's `accessors.test.ts`.

