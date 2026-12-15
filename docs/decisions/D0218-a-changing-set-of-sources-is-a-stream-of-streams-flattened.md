---
id: D218
title: 'A changing set of sources is a stream of streams, flattened (owner, 2026-12-09, #319)'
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
amended_by: []
tags: []
aliases: ["nun R21"]
---

# D218: A changing set of sources is a stream of streams, flattened (owner, 2026-12-09, #319)

Dogfooding a reconnecting feed found `operator` takes one source, so a feed
that hears a new source per connection had to be a `channel` fed by hand:
it took `panics` again, and a connection's `Panicked` could only become a
close, since a `Sender` can't relay a panic.

- **No new primitive: higher-order combinators** (owner). A changing set
  of sources is a `Receiver<Receiver<T, Q>, R>`, flattened into a
  `Receiver<T, R | Q>`. `switchLatest()` follows the newest inner receiver
  and drops the one before it; `mergeAll()` follows every one. Both are
  `operator`s over the outer receiver that subscribe to each inner in
  their observer, as `merge` subscribes to its other arms, so they reuse
  the outer's runtime and relay an inner's end with `sink.forward` (R20):
  a panic comes out a panic, never a close. A reconnecting feed is a
  channel of connections plus `.switchLatest()`.
- **Their ends match `merge`'s** (owner). An inner's clean end retires it. The flatten ends
  once the outer has ended and so have the inners it follows, with the
  last end as is (an inner's `Closed`'s `by` survives); with none live,
  with the outer's own. An `Err` end (`failFast`'s) or a `Panicked`, from
  the outer or an inner, ends it at once, as merge's default
  `onErr: "stop"` does. There is no `onErr: "drain"` option; add one when a use shows up
  (owner).
- **Switch unsubscribes from the inner it drops, and never closes it**
  (owner; closing it, as #330's design notes sketched, was ruled out: it
  would close an inner others still hear). Under
  decision 13 nothing owns anything, and `merge` leaves its arms
  untouched too. Closing is opt-in: hand the switch an inner viewed
  through `closeWhenUnobserved()`, which closes once the switch was its
  last observer. A dropped inner's later end isn't heard. Closing a
  flatten, or its end, unsubscribes from the outer and every inner it
  follows, and closes none.
- **Presence through a flatten:** it is one observer of the outer and of
  each inner it follows (switch: at most one), so an inner's audience
  counts it while it is followed and drops when it is let go. The
  flatten's own audience is its output's, as for any operator; it doesn't
  stop hearing its sources when nobody listens.
- **Main and mini:** main's methods are generated, `this` a receiver of
  mini receivers, so main and mini inners both fit. A mini inner's end
  comes out main at runtime (R19) but is typed `mini.Ending`, as a mini
  `merge` arm's is (#337).
- **Ruled out** (owner): a sender that relays a panic (it fixes the lost
  panic, not the hand-wiring, and must refuse `Ok` outcomes so the closer
  can't be forged), and an operator with no source (it brings `panics`
  back). `concat` and `exhaust` wait for a use (#330).

