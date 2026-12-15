---
id: D96
title: 'The receiver decides values and errors (#237)'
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
aliases: ["effect#8"]
---

# D96: The receiver decides values and errors (#237)

_**Superseded on 2026-12-01** by
[enum, decision 6](D0110-main-infers-as-mini-does-237.md): main infers as mini
does, because of Hyrum's law and the parity rule (#281, types included), and
because this form brought #285's wrong steps. Decision 5 is in force again. The
input rule below holds unchanged, since mini infers the input from both steps
too. The text records the form as it was._

Main's four sequencing combinators keep the receiver's value and error types,
as in enum ([enum, decision 5](D0109-the-receiver-decides-237.md)). A step
supplies one only where the receiver's is `never`:
`Failure("x").orElse(() => Success(1))` is an `Effect<unknown, number, never>`.
_Decided by the owner, 2026-11-30 (#237)._

**The input is inferred from both steps,** as in decision 5, in the two methods
that pass the same input on (`andThen` and `orElse`). A step may read more than
the receiver: after one that reads `Config`, a step that reads `PooledConfig`
(a `Config` that says more) makes a chain that needs `PooledConfig`. Two
unrelated inputs are still a mismatch: annotate the receiver with what both need
(`const both: Effect<Config & Db, string, never> = readsConfig`), or name it
(`andThen<string, Config & Db>(…)`). _Decided by the owner, 2026-11-30 (#250)._

- **Why inputs differ:** a wider value or error is a looser result, which hides
  a mistake until it is used. A narrower input is a stricter one: the chain asks
  for what it reads, and the runtime that can't supply it doesn't type-check.
- **Superseded the same day: the receiver decides the input too,** open as
  `unknown`. The first form of this decision kept the receiver's input and took
  a step's only where the receiver's was `unknown`, so a step that read more was
  rejected. It needed two more helper types, and every `andThen` had to choose
  between two spellings of its step by the receiver's input.
- **A union of effects** takes `and` and `or` in some orders of its arms and not
  in others, as before: the next step must accept what either arm hands it, and
  an argument inferred for one arm may not fit the other. `andThen` and `orElse`
  aren't affected.

