---
id: D84
title: 'Accessors are named after their variant (owner decided, 2026-11-30)'
status: accepted
date: 2026-11-30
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
aliases: ["breaker#18"]
---

# D84: Accessors are named after their variant (owner decided, 2026-11-30)

Supersedes decision 14's accessor names. An accessor is the camelCase of
the variant it reads, as `Result`'s `ok` and `err` are (the patterns skill, "Every
enum is structured like `Option` and `Result`", #110): `BreakerState`'s
`count`, `since` and `trials` become `closed`, `open` and `halfOpen`, and
`GuardError`'s `error` and `details` become `failed` and `blocked`, with no
aliases (pre-1.0). The unwraps already used the variant's name
(`unwrapClosed`, `expectBlocked`, …) and are unchanged.

- **`BreakerEvent` is left as it is.** Its kinds are lowercase (`success`,
  `failure`, `probe`, `trial`, `release`), as the owner gave them
  ([Given](../design/breaker.md#given-owner-2026-11-21)), and its constructors share them, so
  an accessor named after a variant would collide with its constructor.
  Conforming means renaming the kinds, an open question for the owner.
  Its `admission` reads the admission any result event holds. _Superseded
  by [19](D0085-breakerevent-s-kinds-are-pascalcase-owner-decided-2026-11-30.md): the owner renamed the kinds._
- **Pinned** in each feature's `accessors.test.ts`.

