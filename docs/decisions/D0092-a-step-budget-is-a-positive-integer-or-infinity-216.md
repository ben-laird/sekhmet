---
id: D92
title: 'A step budget is a positive integer or `Infinity` (#216)'
status: accepted
date: 2026-11-30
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
aliases: ["effect#4"]
---

# D92: A step budget is a positive integer or `Infinity` (#216)

A fiber `stepBudget` of `0`, a negative number or `NaN` took no step and
rescheduled the fiber every turn; a scheduler's ran no task and dispatched
another empty turn. Either way the loop never ended, and on `sync` `fork`
never returned. A bad budget is a programming error, so it panics
(`InvalidStepBudget`, the budget as its cause; _superseded_ by
[decision 15](D0103-effect-s-panics-carry-an-issue-owner-2026-12-03-164.md): now
`effect/InvalidStepBudget`, with an issue as its cause) where it is given:
`new Scheduler` for the scheduler's, and `new Runtime` for the fiber's, which
covers `ctx.fork` too, since it builds a child `Runtime`. Clamping to 1 was
ruled out: it never hangs, but it hides the mistake. _Decided by the owner,
2026-11-30 (#216)._

One rule covers both: a positive integer, or `Infinity` for no limit.
Everything else is refused, including fractions, though some of them made
progress (a scheduler rounded 2.5 down, a fiber rounded it up, and a fiber even
accepted 0.5). Refusing exactly the budgets that make no progress would give
the two budgets different rules. _Decided by the owner, 2026-11-30 (#216)._

The config fields a budget is reached through are `readonly`
(`SchedulerOptions`, `RuntimeConfig`, `FiberConfig`, and the `config` of
`RuntimeParams` and `ExecutionContextParams`), so the types don't let a checked
budget be replaced. A `Scheduler` copies its options out, but a `Runtime` keeps
the caller's `config` object, shared with every child fiber. TypeScript lets a
mutable object alias a `readonly` one, so an untyped config object can still be
changed after the check. _Decided by the owner, 2026-11-30 (#216)._

