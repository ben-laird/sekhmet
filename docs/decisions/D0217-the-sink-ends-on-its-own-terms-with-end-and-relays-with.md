---
id: D217
title: 'The sink ends on its own terms with `end`, and relays with `forward` (owner, 2026-12-09, #318; amends F6)'
status: accepted
date: 2026-12-09
decision-makers: []
scope: nun
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: [D196]
amended_by: []
tags: []
aliases: ["nun R20"]
---

# D217: The sink ends on its own terms with `end`, and relays with `forward` (owner, 2026-12-09, #318; amends F6)

F6's sink had one `end(outcome)`, taking any `Outcome`. Dogfooding a
userland `timeout` found the two uses it serves pulling against each
other. An operator ending on its own terms had to wrap its end in
Outcome's `Ok`, and when that end is a `Result` (`Ok(Err(TimedOut))`) the
two `Ok`s clash: one has to come through a namespace import, since
test-forms forbids renaming an import to dodge it.

- **`sink.end(r)` takes the bare end value** and ends the output with
  `Ok(r)`. An operator ending on its own terms never ends `Panicked`; a
  throw in its code already does that (R1). So a timeout writes
  `sink.end(Err(timedOut))`, with no `Outcome` import.
- **`sink.forward(outcome)` passes a source's outcome through unchanged:**
  `Ok` ends the output with that value, and `Panicked` ends it panicked,
  the payload untouched and not reported again. An operator that relays
  a source's end shouldn't unwrap it: `Ended: sink.forward`, or
  `sink.forward(outcome.map(f))` for a new end type.
- **Every built-in moved to the pair, with no alias** (pre-1.0). `map`,
  `filter`, `distinct`, `debounce`, `merge` and the presence stream
  forward their source's ends; `failFast` forwards the source's end
  carried into `Ok`, and ends with `end(err(error))` at the first `Err`.
- **Main's sink takes mini parameters:** it is mini's with a `meta`, so
  `forward` takes a mini `Outcome`, which a main one satisfies.
- **Ruled out:** keeping `end(outcome)` and adding `finish(r)` (two ways
  to end normally); `done(r)` (it clashes with `Sender.done()`, which
  means a `Done` ending); and documenting the namespace import.

