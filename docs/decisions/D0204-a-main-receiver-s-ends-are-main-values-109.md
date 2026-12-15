---
id: D204
title: 'A main receiver''s ends are main values (#109)'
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
amended_by: [D216]
tags: []
aliases: ["nun R7"]
---

# D204: A main receiver's ends are main values (#109)

A main `Receiver<T, R = Ending>` defaults to the main `Ending`, and its
ends are main at runtime, so a user names them with main imports
(`Receiver<number, Result<Ending, string>>` is what main `failFast`
returns). A main channel's node holds main `Ending`s, in mini signals: the
internal `open({ panics, closed })` that both `channel`s share hands out a
way to deliver into a new node, and each `channel` builds its own form of
`Sender` over it, with its own form of the receiver's close. Main
`failFast` is hand-written and borrowed, ending with main `Result`s
(mini's and main's share the internal `liftFailures`). Every other
operator passes its source's ends through, so a chain of main operators
stays main; a mini receiver viewed as main (`Receiver.fromMini`) keeps its
mini ends, in its type too (R19, 2026-12-09, makes them main). The edge converts only the outcome around the
end, shallowly: `MainEnd`, `toMainEnd` and `toMainOutcome`
(`./ending/convert`) are gone. Main's `[Symbol.asyncIterator]` is main
`values()` with no arguments (gen-main's `asyncIterator` option, back for
this), so `for await` hands out a main `ended` too.

_Owner, 2026-12-08:_ mini never hands out main values, so `Sender` and
`Subscription` are main/mini features too, each hand-written (gen-main
generates mains of enums and structs, not of classes with private
fields):

- **Mini** (`@sekhmet/nun/sender/mini`, `…/subscription/mini`): mini's
  `channel` hands out the mini `Sender`, whose `send` and `done` return
  what its mini `Deliver` returns, a mini `Result`; mini's `subscribe`
  hands out the mini `Subscription`, whose `status()` is a mini
  `SubscriptionStatus`, on a main receiver too.
- **Main** (`@sekhmet/nun/sender`, `…/subscription`, and the root) extends
  mini. The main `Sender` overrides `send` and `done` to return main
  `Result`s, and its `Deliver` takes a main `Signal`, ending with a main
  `Ending`, and returns a main `Result`. The main `Subscription` overrides
  `status()`; main's `subscribe` wraps mini's subscription's lifetime and
  status in one.
- A main channel's sender converts each signal to main for its `Deliver`,
  and the channel converts it back before the node holds it, so a mini
  observer of a main receiver still hears mini signals. Converting takes
  time, which the patterns skill allows.

