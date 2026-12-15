---
id: D297
title: 'isPending returns a boolean (#244)'
status: accepted
date: 2026-11-30
decision-makers: []
scope: vow
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["vow#8"]
---

# D297: isPending returns a boolean (#244)

_Decided by the owner on 2026-11-30._

- **`isPending` returns a plain `boolean`, in mini and main.** It was a type
  guard for the `Pending` variant. `isResolved` and `isResolvedAnd` still
  narrow, and nothing else about `Vow` changes.
- **A vow resolves in place, so a narrowing to `Pending` goes stale.** Resolving
  inside `if (isPending(vow))` left the vow typed as pending, so a `match` with
  only a `Pending` arm type-checked and threw. `isResolved` is sound: a resolved
  vow never changes.
- **It makes `Vow` a sound exception** to "enums are immutable; slots change"
  ([enum 4](D0108-enums-are-immutable-slots-change-98.md)): nothing narrows to
  the state a vow can leave. A slot's predicates return `boolean` for the same
  reason.
- **`Poll.isPending` stays a guard.** A `Poll` is an immutable snapshot, so
  `poll(vow)` is how to hold a pending state that can't change.

