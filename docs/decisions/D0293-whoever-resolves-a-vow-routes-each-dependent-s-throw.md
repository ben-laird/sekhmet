---
id: D293
title: Whoever resolves a vow routes each dependent's throw (superseded)
status: superseded
date: 2026-11-28
decision-makers: []
scope: vow
issues: []
changes: []
resolves: []
supersedes: [D292]
superseded_by: [D294]
amends: []
amended_by: []
tags: []
aliases: ["vow#4"]
---

# D293: Whoever resolves a vow routes each dependent's throw (superseded)

_Superseded by
[decision 5](D0294-a-single-throw-unchanged-several-as-an-aggregateerror-125.md)
on 2026-11-28 (#125): routing never shipped. Decided by the owner earlier the
same day, with the name `onDependentThrow` provisional._

The principle: no error gets special treatment. So the throws are never
bundled on their way to whoever handles them.

- **A per-throw handler on the resolver.** `vowWithResolver({
  onDependentThrow })` and `new Vow({ executor, onDependentThrow })` (a bare
  executor still works) take an `OnDependentThrow = (thrown: unknown) =>
  void`. `resolve` runs every dependent and hands the handler each throw, on
  its own, in order. Whatever the handler throws back is gathered, and
  `resolve` throws it at the end as one plain `AggregateError`.
- **Without a handler, the behavior from before #125 holds:** each throw is
  gathered, and `resolve` throws a plain `AggregateError` of them all (even
  for one throw), nested once per derived vow a throw passed through.
- **Derived vows inherit.** `map`, `andThen`, `zip`, `zipWith` and `all`
  build their vow with a forwarding handler. Each subscribes to its sources
  through one private helper that, when a source's dependent fires, records
  that source's handler before resolving the derived vow. So a derived vow's
  dependents' throws go to the handler of the vow whose dependent resolved it,
  through any depth of derivation: the source's for `map`, `zip` and `all`,
  and the chained vow's when an `andThen` step's vow resolves later. To make
  that handler readable, the `Pending` variant holds a `PendingVow` (`{
  subscribe, onDependentThrow }`) instead of the bare `subscribe`. A main
  view from `fromMini` shares the mini vow's variant, so it shares the
  handler too.
- **Panic's vows route to the boundary.** The vow `catchUnwind` hands back
  is made with a handler that reports each throw once, by identity; panic
  no longer unpacks anything. Code that resolves a vow on someone else's
  stack routes it with `onDependentThrow: (thrown) =>
  panics.catchUnwind(() => { throw thrown; })`.

Why: it removed the cause, not the symptom. Each throw kept its identity, so
report-once needed no help.

Why routing was dropped:

- **It added an option to vow,** plus the machinery to inherit it: a
  `PendingVow` in place of the bare `subscribe`, a `ThrowRoute`, and an
  `inherit` path through every combinator. Vow is meant to stay minimal.
- **It had a re-delivery bug.** A handler that threw back was called again
  once per derivation level: a derived vow gathered the throw-back, threw it
  out as an `AggregateError`, and its source routed that to the same handler.
  The fix needed still more machinery.

