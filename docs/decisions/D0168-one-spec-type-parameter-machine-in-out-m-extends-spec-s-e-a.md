---
id: D168
title: 'One spec type parameter: `Machine<in out M extends Spec<S, E, A, R>>`'
status: accepted
date: 2026-11-21
decision-makers: []
scope: machine
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["machine#1"]
---

# D168: One spec type parameter: `Machine<in out M extends Spec<S, E, A, R>>`

A machine's types are its state variants `S`, event variants `E`, what each
state accepts `A` (state kind → union of event kinds) and its handlers'
refusal `R`. They travel bundled as one `Spec`, so every related type takes
one argument: `Table<M>`, `State<M>`, `StateOf<M, "Open">`,
`Transition<M>`, `Rejection<M>`. `A` defaults to "every state accepts every
event" and `R` to `never`.

- **Alternative:** `Machine<in out S, in out E>` as the issue sketched, with
  `A` and `R` as trailing parameters (four in all), or with no `A` at all
  (rows optional per event, every rejection found at run time).
- **Cost:** `Spec` is variant tuples, not the user's enum class, so `state()`
  is a plain `Enum<S>`. An enum class with no members of its own (`Option`,
  `Result`, a `class BreakerState extends Enum<…> {}`) is structurally the
  same and passes to its guards; a main class with methods would be lost.
- **Cost:** TypeScript measures a handler's variance over the whole spec, so
  a `Table<Door>` is not a `Table<LooseDoor>` even when the two specs differ
  only in their refusal and no handler refuses. Separate parameters would
  measure each part on its own.

