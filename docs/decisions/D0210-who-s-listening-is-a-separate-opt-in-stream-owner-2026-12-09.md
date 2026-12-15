---
id: D210
title: 'Who''s listening is a separate, opt-in stream (owner, 2026-12-09, #315)'
status: accepted
date: 2026-12-09
decision-makers: []
scope: nun
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: [D215]
tags: []
aliases: ["nun R13"]
---

# D210: Who's listening is a separate, opt-in stream (owner, 2026-12-09, #315)

_Amended by R18 (2026-12-09): `observers()` and `presence()` moved off the
views, into the audience a main view's `meta.audience()` and mini's
`audience(view)` hand out. The rest stands._

Dogfooding found that nothing tells a producer, or an operator in the middle
of a chain, that nobody downstream listens any more (#315's G2 and L2): a
log batcher kept arming flush timers for a shipper that had died, and
closing a `failFast` view left its source redialing. Decision 13
(independent lifetimes; nothing owns anything else) and P5's June rule
("nothing should happen" when a receiver's last connection closes)
**stand**: nothing closes or ends by default. Instead, "who's listening" is
observable.

- **A separate stream, not a signal.** `sender.presence()`,
  `receiver.presence()` and an operator's `sink.presence()` each return a
  new nun receiver of `Presence`, `Joined({ count })` / `Left({ count })`,
  an enum structured like `Option`, with a main generated from mini. The
  data `Signal` gains no variants, so nothing changes for anyone who
  doesn't subscribe, and only who subscribes pays: a node whose presence
  nobody asked for keeps only its count (the size of its observer set). "No
  one is listening any more" is `Left({ count: 0 })`.
- **The current count first.** A presence subscriber first hears where the
  count stands, as the event that would have left it there:
  `Left({ count: 0 })` for nobody, otherwise `Joined({ count })`, so it
  never guesses the starting state and a reader that pauses on
  `Left({ count: 0 })` is paused from the start. The presence node replays
  its latest event to each new subscriber in mailbox order, so the greeting
  never overtakes an event queued before it.
- **`observers(): number`** on a receiver, a sender and a sink is the same
  count as a poll (#322 can build on it).
- **Direct counting.** A node counts what is attached to it: subscriptions,
  and operators reading it. An operator stays attached until its output
  ends or closes, so the signal travels up a chain only through operators
  that react to it, and a stateful operator never misses a value.
- **Trampolined, never recursive.** A count change is a step in the
  counted node's own mailbox: it waits behind all mail queued before it
  (a throwing observer's `Left` comes after the other observers heard the
  value), and is never heard in the middle of a delivery.
- **An event's count can be stale.** Each event carries the count it left
  when it happened. Observers that join or leave before it is heard change
  `observers()` but not the event, so during a delivery the two can
  differ: a subscriber that closes itself and subscribes another in one
  delivery queues `Left({ count: 0 })` then `Joined({ count: 1 })`, and
  the `Left` is heard while `observers()` is 1. Anyone acting on a count
  checks `observers()` when it hears the event; `closeWhenUnobserved` does
  (a review found it closing on the stale `Left`, 2026-12-09).
- **Its end.** When the counted node's stream ends, its subscriptions end
  and its operators stop, so the presence stream hears the leaves down to
  `Left({ count: 0 })` and then ends with `Ended(Ok(Done()))`. On a node
  that already ended, a new presence stream has ended too. Each
  `presence()` call is its own receiver, with its own lifetime: closing it
  stops only that one hearing the count. A presence receiver has a
  `presence()` of its own, made only when asked, so nothing recurses.
- **Where an operator reaches it: its sink.** `start` sees only the sink,
  so `sink.observers()` and `sink.presence()` count the output. Main's
  operator hands out a main sink whose `presence` is a main receiver of
  main `Presence`s.
- **A self-built sender takes a census (owner, 2026-12-09).** `Sender`'s
  public constructor (R9) requires `audience`, the source of its count:
  an `Audience`, `{ observers, presence }`, which a channel's sender, a
  main receiver and an operator's sink each already are (a mini receiver
  is forwarded as `{ observers: () => observers(r), presence: () =>
  presence(r) }`). Its `observers()` and `presence()` are its audience's,
  so its presence ends when its audience's does. A default of 0 was ruled
  out: a self-built sender delivers to something, so "nobody is listening"
  could be false. A channel's sender is built the same way, over its
  receiver, so nun has no sender subclass that counts.
- **Refcounting is opt-in:** `closeWhenUnobserved()` (a mini function and
  a main method) returns a view that closes itself when its count drops to
  0 after having been above 0, built on its presence. A view nobody has
  joined yet stays open. Its close stops it hearing its source, so the
  source's count drops in turn.
- **Not here:** `send` returning `Ok` with no subscribers (#322), and the
  "drained" signal (#331).

