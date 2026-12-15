---
id: D67
title: A guard takes the recovery and its open-state policy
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
aliases: ["breaker#1"]
---

# D67: A guard takes the recovery and its open-state policy

_The residue union is superseded by [decision 9](D0075-the-stand-in-has-the-residue-s-own-type-owner-2026-11-21.md);
the rest stands._

`breaker.guard({ recovery, whenOpen })` returns a `Recovery<T, R | S,
GuardError<E, C>>` (the main class, so it chains). `whenOpen` is an
`OpenPolicy<S, C>`, `(turnaway) => FailureMode<S, C>`, given per guard
because a stand-in residue belongs to the call; `failClosed` is the v1
default to pass.

- **Alternative:** the policy on the breaker (`new Breaker({ whenOpen })`):
  one policy for every guarded call, but it can't know each call's residue
  type.
- **Alternative:** `guard(recovery)` with an optional policy defaulting to
  `failClosed`; the type of `C` without the argument needs overloads.

