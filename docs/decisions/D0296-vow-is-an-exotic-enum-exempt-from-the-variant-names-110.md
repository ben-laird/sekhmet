---
id: D296
title: 'Vow is an exotic enum, exempt from the variant names (#110)'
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
aliases: ["vow#7"]
---

# D296: Vow is an exotic enum, exempt from the variant names (#110)

_Decided by the owner on 2026-11-30._

- **The rule:** a variant's kind and constructor share one PascalCase name,
  and its accessor, predicates and unwraps carry that name
  (`.claude/skills/patterns/reference.md`, "A variant has one name"). By it, `Vow` would have
  a `Resolved(value)` constructor, a `Pending` constructor and a
  `resolved(vow)` accessor.
- **`Vow` is exotic: its constructors don't take one payload per variant.**
  A `Pending` vow holds a subscribe function, not a value anyone passes in,
  and it is only ever made together with the resolver that settles it
  (`vowWithResolver()`); a bare `Pending(subscribe)` would build a vow
  nothing can resolve. So `Pending` has no constructor of its own.
- **Its names stay:** `resolved(value)` builds a settled vow and
  `value(vow)` reads one as an `Option`. They read as the operations they
  are, and the variant-named `Resolved`/`resolved` pair would swap the
  meanings of two names every vow user already knows.

