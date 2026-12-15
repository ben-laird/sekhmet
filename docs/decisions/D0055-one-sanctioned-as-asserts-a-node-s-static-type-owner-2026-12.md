---
id: D55
title: 'One sanctioned `as` asserts a node''s static type (owner, 2026-12-13)'
status: accepted
date: 2026-12-13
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
aliases: ["atum S10"]
---

# D55: One sanctioned `as` asserts a node's static type (owner, 2026-12-13)

A view is a Proxy and a node a runtime clone of a `T`, which TypeScript
can't follow, so something must say "this is a `StoreView<T>`". As first
built, a private overload did it without an `as`. The owner's decision
(2026-12-13): one greppable `as` is better than an overload or a lying
type guard, which assert the same thing where no one can grep for it. So
`described<T>(value: object): T` in `src/store/kernel.ts` is
`return value as T`, with a why comment, the one place a store asserts a
type. It is the one sanctioned kind of `as` (`.claude/skills/patterns/reference.md`, "The
one sanctioned `as`"), listed in `SANCTIONED_CASTS` in
`scripts/ci/src/readiness/as-casts.ts`, whose readiness check `as-casts`
fails a new cast anywhere in package source.

