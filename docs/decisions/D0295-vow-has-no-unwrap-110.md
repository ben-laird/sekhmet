---
id: D295
title: 'Vow has no unwrap (#110)'
status: accepted
date: 2026-11-29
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
aliases: ["vow#6"]
---

# D295: Vow has no unwrap (#110)

_Decided by the owner on 2026-11-28; recorded 2026-11-29._

- **`Vow` has no `expect…`/`unwrap…` set.** #110's enum-shape rule gives
  almost every enum one, and asks for each exception to be recorded with its
  reason. This is `Vow`'s.
- **A pending vow has no value to unwrap.** `unwrap` would have to panic on
  every vow that hasn't resolved yet, so it would read as a value accessor
  while really being a timing assertion.
- **A vow is read through what says how:** `poll()` for its state now, so
  sync work reads `vow.poll().expectReady(…)`, panicking with a message when
  it is still pending; `value()` for an `Option`; and `wait()` for a promise
  of the value.

