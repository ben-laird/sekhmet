---
id: D99
title: '`zipWith` takes an object, and `combine` the pair (owner, 2026-12-02, #289)'
status: accepted
date: 2026-12-02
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
aliases: ["effect#11"]
---

# D99: `zipWith` takes an object, and `combine` the pair (owner, 2026-12-02, #289)

`zipWith(self, { other, combine })` in mini and in concurrency's function, and
`effect.zipWith({ other, combine })` on main `Effect`: `zip`, combined by a
function. Its argument is an object, `ZipWithParams`, per the named-arguments
rule, so a call says which effect is the other side and which function combines
them.

`combine` takes one parameter, the pair `zip` yields:
`combine: (pair: [left: T, right: U]) => V`, called as
`combine: ([name, posts]) => …`. One parameter keeps it within the
named-arguments rule, which exempts a single-parameter callback; the pair is the
shape `zip` already yields, so `zipWith` is `zip`, then `map` with the same
callback; and destructuring lets callers keep their own names for the two
values.

It is built so, `map(zip(self, other), combine)`, and shares their code: it
fails, panics and cancels as `zip` does, a throw in `combine` is an exception as
in any operator, and it takes the steps of the two written out, two more than
`zip`. It inherits `zip`'s known bugs too (#218, #248).

Alternatives ruled out:

- _Positional, `zipWith(self, other, combine)`, as in Effect-TS:_ breaks the
  named-arguments rule; the owner chose the object.
- _A `combine` of two values, `(left, right) => V`:_ a two-parameter callback,
  which the named-arguments rule doesn't exempt, and a different callback from
  the one `zip(…).map(…)` takes.
- _A `combine` of an object, `({ left, right }) => V`:_ names the values `left`
  and `right` at every call, or makes callers rename them, and is a shape `zip`
  doesn't yield.

