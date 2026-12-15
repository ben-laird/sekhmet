---
id: D291
title: 'A main Vow with the full method set (#111)'
status: accepted
date: 2026-11-28
decision-makers: []
scope: vow
issues: []
changes: []
resolves: []
supersedes: [D290]
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["vow#2"]
---

# D291: A main Vow with the full method set (#111)

_Decided by the owner on 2026-11-24 (needed now, not later) and 2026-11-28
(the full method set)._

- **`@sekhmet/vow` is the main, method-chaining `Vow`**, a class extending
  the mini `Vow` with every mini function as a method (`map`, `andThen`,
  `zip`, `zipWith`, `wait`, `value`, `poll`, `isResolved`, `isResolvedAnd`,
  `isPending`) and a static `fromMini`, like main `Option` and `Result`. A
  main user never needs to reach for mini.
- **Mini stays the minimal, tree-shakable form**, at `@sekhmet/vow/mini` and
  `@sekhmet/vow/mini/*`.
- **Main is generated from mini by `scripts/gen-main`.** Two gen-main
  additions make that possible: `construct: "executor"`, since `Vow`'s
  constructor takes an executor rather than a variant (a `fromMini` view is
  built with an executor that does nothing, then rebound to the mini vow's
  struct params, so it shares the mini vow's state and dependents); and the
  conversion of a returned interface's fields, so `vowWithResolver` returns
  a main `Vow` in its `VowWithResolver`.
- **Constructors return main vows:** `resolved`, `vowWithResolver`, `all` and
  `new Vow(executor)`. `value` and `poll` return `@sekhmet/enum`'s main
  `Option` and `Poll`, by the rule that a conversion to another feature's
  type returns that feature's main class.
- **Pointing the root at main is a breaking change**: the root no longer
  exports the free functions that became methods. Pre-1.0, that is a minor
  version bump.

Why: #109's rule is that a package with no main/mini split hands out main
values, and `Vow` is the most common of them, since every maybe-async API
returns one. Its root re-exporting mini left no main form to hand out.

