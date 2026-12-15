---
id: D64
title: 'An async recipe panics with `atum/AsyncRecipe`, and nothing commits'
status: accepted
date: 2026-12-13
decision-makers: []
scope: atum
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["atum S19"]
---

# D64: An async recipe panics with `atum/AsyncRecipe`, and nothing commits

As first built, a recipe that returned a promise committed its writes
before the first `await` and dropped the rest: the draft was dead by
then, so the later writes rejected the promise with `atum/DraftEscaped`,
reported as an unhandled rejection. Now `update` reads what the recipe
returned, as seshat's `transact` does for `seshat/AsyncBody`: a thenable
(anything with a callable `then`, read once, a throwing getter counting
as none) panics with `atum/AsyncRecipe` before the commit, so nothing
commits. A native promise's rejection is handled first, through a
`Promise.prototype.then` captured at load, which brand-checks, so no
method of the caller's object is called.

