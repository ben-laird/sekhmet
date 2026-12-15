---
id: D216
title: '`Receiver.fromMini` hands out main ends (owner, 2026-12-09, #323; amends R7)'
status: accepted
date: 2026-12-09
decision-makers: []
scope: nun
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: [D204]
amended_by: []
tags: []
aliases: ["nun R19"]
---

# D216: `Receiver.fromMini` hands out main ends (owner, 2026-12-09, #323; amends R7)

R7 left a mini receiver viewed as main with its mini ends, so
`main.merge([miniReceiver])` was `Receiver<T, Ending | mini.Ending>`, and
a widget built with mini meeting an app built with main took a
twelve-line `withMainEnds` operator. A main receiver hands out main
values (#109), so:

- **`fromMini` converts nun's own end types, per value, as they pass.**
  Every mini `Ending` end becomes a main `Ending`, and every mini
  `Result` end a main `Result`, whose `Ok`'s mini `Ending` becomes main
  too. Any other end, and an end already main, passes through as it is;
  values are untouched. At runtime `fromMini` sees only values, and a
  `failFast` `Err(e)` can't be told from a `Result` end of your own, so a
  mini `Result` end of your own comes out main too, and the docs say so.
  That is type-sound: a main class extends its mini one, so the main
  value is still the `R` it stood for.
- **Its types come through overloads:** `mini.Receiver<T, mini.Ending>`
  is `Receiver<T, Ending>`, `mini.Receiver<T, mini.Result<mini.Ending,
  E>>` is `Receiver<T, Result<Ending, E>>`, and the general `<T, R>` keeps
  `R`, last. A first overload takes a main `Receiver<T, R>` and keeps its
  type: once a main receiver has been inferred against the mini overloads,
  TypeScript can relate unrelated ends (a main `Result<number, string>` end
  matched the `Ending` overload in a probe), so a main receiver never
  reaches them. For the same reason, main `failFast` passes `fromMini` its
  type arguments, `<T, Result<R, E>>`, so a generic `R` can't land on the
  `Result` overload.
- **The view shares the mini receiver's node and lifetime.** _(Amended by
  R32: it is built from the mini receiver's sealed kernel, the same
  parts.)_ Its params
  are the mini receiver's, with `OBSERVE` wrapped (one closure per
  subscribe, which converts the end inside an `Ended(Ok(end))`; a `Next`
  passes through) and `CLOSED` converted once. Its `CENSUS`, `AUDIENCE`
  and `lifetime` are the same objects, so a view's subscription is one
  observer on the node, counted by the mini receiver's audience, and
  closing the view closes the mini receiver. A main receiver is returned
  as it is, and gen-main's methods call `fromMini` on every step, so a
  converted end is checked with `instanceof` and kept when it is already
  main, without a new signal.
- **gen-main's `fromMini` option** names a hand-written converter
  (`withMainEnds`, `receiver/main/main-ends.ts`), whose overloads and
  docs the generated static takes, the way a borrow reads a method's
  signature from its function.
- **`merge`'s type still unions the arms' ends.** `merge` is typed from
  mini's signature, `R | ReceiverEnd<Inputs[number]>`, so
  `main.merge([miniReceiver])` hands out a main `Ending` at runtime but is
  typed `Ending | mini.Ending`; view the arm first,
  `merge([Receiver.fromMini(miniReceiver)])`, for `Receiver<T, Ending>`.
- **Ruled out:** tagging each receiver's end form in its params (every
  combinator would have to carry the tag), converting `Ending` alone (a
  fail-fast widget would still need the operator), and leaving the
  operator as the recipe.

