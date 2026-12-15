---
id: D219
title: 'Senders over senders: `preprocess`, `filter` and `fanOut` (owner, 2026-12-09, #329)'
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
aliases: ["nun R22"]
---

# D219: Senders over senders: `preprocess`, `filter` and `fanOut` (owner, 2026-12-09, #329)

Every combinator was on the receiver side; a sender had only `send`,
`done`, `close` and `lifetime()`. An island writing its own events onto an
app's bus got a narrower sender only by variance, with no change of shape.

- **Names** (owner): `preprocess(f)`, the contramap (`f` runs before the
  send), `filter(p)` and `fanOut(targets)`; each is a method on the main
  `Sender` and a free function in mini (`@sekhmet/nun/sender/mini`).
  `contramap` and `map` (backwards on a sender) were ruled out.
- **A derived sender is its own `Lifetime`** (owner), a narrower capability
  than what it writes to. Its `done()` and `close()` end only the view,
  refusing its later sends with that `Ending`, and the stream goes on for
  every other writer: only a holder of the inner sender ends it, the dual
  of closing a `map`'d receiver. Write-through and send-only senders were
  ruled out.
- **Refusals stay `Result<void, Ending>`** (R16). `filter`'s dropped value
  is `Ok` (owner), as #322's unobserved send is. A refusal from what a view
  writes to means that has ended for good, so the view keeps the `Ending`
  and refuses every later send and `done()` with it (owner, 2026-12-09,
  kept as built: a `done()` on a view that has heard its inner end would
  otherwise be `Ok`).
- **`fanOut`** (owner) drops a target that refuses and is `Ok` while one
  target took the value; when the last goes, that send and every later
  one are refused with that target's `Ending`. Closing it ends only the
  fan-out; it writes to its targets and owns none. Mini's is
  `fanOut(self, targets)`, main's `self.fanOut(targets)`, as `merge` takes
  its other arms; `self` is the first target, so a fan-out never starts
  empty.
- **A throwing callback** (owner, for `f`): it runs under the inner
  sender's panic runtime, is reported once, and closes the view, so that
  send (owner, 2026-12-09, kept as built: the throwing send itself returns
  `Err(Closed({ by: "sender" }))`) and every later one are refused with
  `Closed({ by: "sender" })`; the inner stream is untouched, and `Closer`
  stays `"sender" | "receiver"`. `filter`'s predicate does the same
  (owner, 2026-12-09, kept as built, by symmetry). Only user callbacks run
  under the view's boundary: a throwing inner `send` is not caught there
  (owner, 2026-12-09, kept as built). The callback's result is boxed
  before the boundary, so a `T` that is a promise is sent as a value, not
  adopted.
- **Built on the public `Sender` constructor** (implementer's choice), not
  a sender-side operator: a derived sender is a `Deliver` with a little
  state (its own ending), and the constructor already gives it its own
  lifetime and delivers its close on `ending` (R11). One internal
  `derivedDeliver` serves both forms, each building its own `Sender`.
  The sender now holds its panic runtime under an internal `PANICS` key,
  beside `AUDIENCE`, so a derived sender runs under it. _(Amended by R32:
  both are in the sender's sealed box.)_
- **Audience: it stops counting once the view writes nowhere** (owner,
  2026-12-09). An audience describes where the view's sends would go, so
  `closeWhenUnobserved`-style logic (a producer pausing on `Left({ count:
  0 })`) can't be fooled by a dead view. While a `preprocess` or `filter`
  view is live, its audience counts the inner sender's (its own object,
  no longer the inner one itself); once the view has ended (closed, done,
  panicked, or keeping an inner refusal), it reports 0, and its presence
  stream hears a last `Left({ count: 0 })` if its count was above 0, then
  ends with `Done()`, as a closed receiver's does; a presence stream asked
  for later has ended too. A fan-out's sums only its live targets: a
  dropped target leaves the sum, and the presence stream hears `Left`
  with the sum left; when the fan-out ends (its last target dropped, or
  closed or done), it reports 0 and its presence stream ends the same
  way. A presence stream also ends once every live target's has, since
  nothing can join them. Both are one internal `Reach` (the live targets
  and the census over them), a `preprocess` view being a reach of one.
  Main's are main audiences, so its presence stream holds main
  `Presence`s. _As built in 755265c0_, `preprocess` and `filter` forwarded
  the inner sender's audience object, so a dead view kept counting, and a
  fan-out kept counting its dropped targets; that was ruled out.
- **Main types:** `filter` and `fanOut` take mini's signature with `self`
  as `this` (`filter<SelfT = T>(this: Sender<SelfT>, …)`), since `T` in a
  predicate's parameter would break the class's `in T` (the patterns skill,
  "Joint type parameters").

