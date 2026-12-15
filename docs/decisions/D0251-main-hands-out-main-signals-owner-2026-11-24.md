---
id: D251
title: 'Main hands out main signals (owner, 2026-11-24)'
status: accepted
date: 2026-11-24
decision-makers: []
scope: nun
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["nun P18"]
---

# D251: Main hands out main signals (owner, 2026-11-24)

_Owner-decided:_ the prototype's mini signals through the main API were a bug
against #109. The main API hands out main values, so an observer subscribed
through a main `Receiver` hears main `Signal`s (`signal.isNext()` works), and
its async iterator, `iterate()` or `for await`, yields main `Signal`s. Mini
delivers mini.

- The kernel still builds mini signals, so the mini receiver never loads the
  main `Signal`. Conversion happens at the main edge, in the generated main
  `Receiver`: `subscribe` wraps its observer in one that converts each
  signal, and `iterate` wraps the mini iterator eagerly (it subscribes when
  called, as mini's does).
- This took two `gen-main` features (see P20): converting a callback
  parameter's arguments, and converting a returned async iterator, with an
  `asyncIterator` option for the main class's `[Symbol.asyncIterator]`.
  _Superseded by D5 (2026-12-08): `iterate` is gone, main's hand-written
  `values` returns a main `ended`, and the async-iterator conversion left
  gen-main; the callback conversion stays, for `let` (`through` since R34)._
- `let` (`through` since R34) hands its function a main `Receiver` too, from the same callback
  conversion.

