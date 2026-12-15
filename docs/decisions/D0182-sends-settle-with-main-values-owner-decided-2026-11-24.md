---
id: D182
title: 'Sends settle with main values (owner decided, 2026-11-24)'
status: accepted
date: 2026-11-24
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
aliases: ["machine#15"]
---

# D182: Sends settle with main values (owner decided, 2026-11-24)

The machine has no main/mini split, so it hands out main values
([#109](https://github.com/ben-laird/sekhmet/issues/109)): a send settles
with a main `Outcome` (`@sekhmet/panic/outcome`) of a main `Result`, whose
methods (`unwrap`, `isPanicked`, then the `Result`'s `unwrapErr`, `isOk`,
…) are at hand. A main value subclasses
the mini one, so the mini functions still take it.

- **Why:** a package with no split chooses for its callers, and its
  callers aren't tree-shaking it. Mini outcomes gave them no methods and
  didn't compare equal to the main ones other packages hand out.
- **Kept mini:** the guard the handlers run under is internal and still
  builds mini outcomes; the engine builds a main one from each as it
  settles a send.
  `Vow` has no main form, so a send is still a `Vow`. _This whole bullet is
  superseded by
  [decision 18](D0185-replayed-onto-main-s-protocols-2026-11-29.md): the private
  guard is gone and internals still build mini vows, but `Vow` has a main
  form now, and a send is one._
- **Pinned** in `src/machine.test.ts` ("a send settles with a main
  Outcome").

