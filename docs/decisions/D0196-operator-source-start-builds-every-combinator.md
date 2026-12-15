---
id: D196
title: '`operator({ source, start })` builds every combinator'
status: accepted
date: 2026-12-08
decision-makers: []
scope: nun
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: [D200, D217]
tags: []
aliases: ["nun F6"]
---

# D196: `operator({ source, start })` builds every combinator

`start` receives the output's sink: `send(value)`, and `end(outcome)`, any
`Outcome`, a panic included, which also stops the output hearing the
source. (R20 splits `end` in two: `end(r)` and `forward(outcome)`.) It returns the observer of the source's signals and an optional
`release`, run once, on the first of the output's end and its close (R5).
The output runs under the source's panic runtime, so a userland combinator
needs no runtime of its own, and a throwing handler, `start` or `carry`
ends it with `Panicked`, as the built-ins do (R1).

- `map`, `filter`, `distinct`, `failFast`, `debounce` and `merge` are
  operators (merge subscribes to every arm, itself first, in `start`, and
  closes them in `release`), and `stamp` and `unwrap` are `map`s. The
  internal `lift` is gone.
- An operator that keeps its source's end type closes with the source's
  close value. One that changes it gives `carry`, which maps the source's
  ends into the new type (`failFast`'s is `Ok`); closing the output
  delivers the source's close carried through it, so its closer is still
  the one the view was built with (F7). An operator author decides what
  the output's ends mean, through `sink.end`, `sink.forward` (R20) and
  `carry` (R2).
- Main's `operator` is hand-written: its observer hears main `Signal`s, and
  it returns a main `Receiver`. It is exported at `@sekhmet/nun/receiver`,
  as mini's is at `@sekhmet/nun/receiver/mini` (R8).

