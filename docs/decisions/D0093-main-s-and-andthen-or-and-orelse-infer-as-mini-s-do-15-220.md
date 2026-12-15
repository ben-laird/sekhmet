---
id: D93
title: 'Main''s `and`, `andThen`, `or` and `orElse` infer as mini''s do (#15, #220)'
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
aliases: ["effect#5"]
---

# D93: Main's `and`, `andThen`, `or` and `orElse` infer as mini's do (#15, #220)

_Superseded on 2026-11-30, for values and errors, by
[decision 8](D0096-the-receiver-decides-values-and-errors-237.md), and **in force
again from 2026-12-01**, when decision 8 was superseded
([enum, decision 6](D0110-main-infers-as-mini-does-237.md)): the four methods
are mini's signatures with `self` as `this`, so they join what mini joins. The
signature below is the old form; today's is
`andThen<U, SelfI = I, SelfE = E, SelfT = T>(this: mini.Effect<SelfI, SelfT, SelfE>, nextStep: (value: SelfT) => mini.Effect<SelfI, U, SelfE>): Effect<SelfI, U, SelfE>`,
whose receiver erases nothing, so a union of effects whose callback would be
handed different values or errors is rejected, as in mini._

Main's four sequencing combinators infer what the receiver and the argument
both supply from the two together, as mini's free functions do, through a
typed `this` ([enum, decision 3](D0107-main-s-and-andthen-or-and-orelse-infer-as-mini-s-do-15.md)):
the error in `and` and `andThen`, the value in `or` and `orElse`, and the input
in the two that pass the same input on.
`andThen<U, SelfI = I, SelfE = E>(this: Effect<SelfI, unknown, SelfE>, nextStep:
(value: T) => mini.Effect<SelfI, U, SelfE>): Effect<SelfI, U, SelfE>`. So a
step that can't fail (`E` is `never`) may be followed by one that can, and one
that reads nothing of its input by one that reads `Config`. _Decided by the
owner, 2026-11-30 (#15, #220)._

Two errors of unrelated classes are still a mismatch, as in Rust. Widening to
`E | F` was ruled out: an error nobody meant to add would join the union
silently. What TypeScript joins from two candidates does join, as in mini: two
string-literal errors become a union, and of two classes the one the other
structurally fits wins (enum, decision 3).

`Effect` is declared `Effect<in I, out T, out E>`, the variance it already had,
since the receiver erases the parameters a method doesn't share by it. An
effect from a conditional's two arms (`ok ? Success(1) : Failure(error)`) then
chains as it does in mini.

