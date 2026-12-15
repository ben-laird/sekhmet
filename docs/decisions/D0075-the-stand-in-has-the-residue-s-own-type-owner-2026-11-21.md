---
id: D75
title: 'The stand-in has the residue''s own type (owner, 2026-11-21)'
status: accepted
date: 2026-11-21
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
aliases: ["breaker#9"]
---

# D75: The stand-in has the residue's own type (owner, 2026-11-21)

No union in a guard's residue. `guard<T, R, E, C>({ recovery:
Recovery<T, R, E>, whenOpen: OpenPolicy<R, C> }): Recovery<T, R,
GuardError<E, C>>`: the policy's stand-in has the recovery's residue type
`R` (inferred from the recovery alone, through `NoInfer`), so a stand-in of
another type is a type error rather than a widened `R | S`. `failClosed`, a
`FailureMode<never, Turnaway>`, still fits any guard, since `FailureMode` is
covariant in its open side. Pinned in `src/breaker.test.ts` ("a stand-in
has the guarded recovery's own residue type").

