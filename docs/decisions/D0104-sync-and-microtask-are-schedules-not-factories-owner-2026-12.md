---
id: D104
title: '`sync` and `microtask` are schedules, not factories (owner, 2026-12-13, #364)'
status: accepted
date: 2026-12-13
decision-makers: []
scope: effect
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["effect#16"]
---

# D104: `sync` and `microtask` are schedules, not factories (owner, 2026-12-13, #364)

`sync()` and `microtask()` took no options and held no state, yet were
factories. Forgetting the call compiled: a function with no parameters that
returns a value is assignable to `ScheduleFn`, so
`new Scheduler({ schedule: microtask })` type-checked, and the scheduler called
`microtask(runStep, ctx)`, which ignored its arguments and returned a function
nobody ran. Fibers never stepped, and nothing said why. The four strategies
that take options (`macrotask`, `adaptive`, `throttled`, `batched`) fail to
type-check when passed uncalled, so they had no such hole.

The owner decided to make `sync` and `microtask` plain, frozen `ScheduleFn`
constants: `schedule: microtask` is now the correct form and `microtask()` a
type error, so the mistake can't be written. The four with options stay
factories. Pre-1.0, there is no alias: `sync()` becomes `sync` and
`microtask()` becomes `microtask`.
