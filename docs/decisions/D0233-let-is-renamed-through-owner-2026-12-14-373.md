---
id: D233
title: '`let` is renamed `through` (owner, 2026-12-14, #373)'
status: accepted
date: 2026-12-14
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
aliases: ["nun R34"]
---

# D233: `let` is renamed `through` (owner, 2026-12-14, #373)

P15 named the combinator that hands a receiver to a function `let`. `let`
can't be a binding's name, so the mini function was declared `letIn` and
exported `as let`, and every mini import had to rename it
(`import { let as apply }`). The owner's decision (2026-12-14): rename it
`through`, in both forms, declared and exported under that one name. It
replaces P15.

- **Why `through`:** it reads as "pass it through my combinator":
  `receiver.map(f).through(stamp({ scheduler }))`. The owner weighed and
  turned down `letIn` (it reads oddly as a method, and `let … in` means a
  binding in the ML languages), `pipe` (`@sekhmet/schema`'s `pipe`
  composes schemas, a different meaning) and `operate` (nun's internal
  `operate` builds operator nodes, and `fn` may return anything, not only
  a receiver).
- **What it is for:** usually just a clean way to compose your own
  operators (built with `operator({ source, start })`) into a method
  chain, in place of `stamp({ scheduler })(receiver.map(f))`. It returns
  what `fn` returns, so a one-off step works too. The README, the
  combinator recipes and the glossary say so.
- **A clean break:** nun is pre-1.0 and unpublished, so `let` is gone,
  with no alias or deprecated method. The mini module is
  `@sekhmet/nun/receiver/mini/through`, and gen-main generates main's
  `.through(fn)` from it with no special case.

