---
id: D78
title: 'The breaker hands out main values (owner decided, 2026-11-24)'
status: accepted
date: 2026-11-24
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
aliases: ["breaker#12"]
---

# D78: The breaker hands out main values (owner decided, 2026-11-24)

The breaker has no main/mini split, so what it returns is the main form
([#109](https://github.com/ben-laird/sekhmet/issues/109)): a guard is a
main `Recovery`, which settles with main `Outcome`s, and `failClosed`
answers with a main `FailureMode`. An `OpenPolicy` may still answer with a
mini `FailureMode`, since a policy is the caller's input and a main value
subclasses the mini one.

- **Why:** a package with no split chooses for its callers; with the
  machine's sends now main too ([machine decision 15](../design/machine.md)),
  the breaker's and the machine's outcomes compare equal.
- **Kept mini:** the guard's internal outcomes; the main `Recovery`
  converts them as it settles.
- **Pinned** in `src/breaker.test.ts` ("a breaker hands out main values").

