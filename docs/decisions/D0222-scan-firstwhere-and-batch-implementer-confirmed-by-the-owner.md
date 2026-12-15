---
id: D222
title: '`scan`, `firstWhere` and `batch` (implementer, confirmed by the owner 2026-12-12, #341)'
status: accepted
date: 2026-12-12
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
aliases: ["nun R25"]
---

# D222: `scan`, `firstWhere` and `batch` (implementer, confirmed by the owner 2026-12-12, #341)

Three combinators the dogfood rounds kept writing by hand: a running fold
(F12, round 1), a wait for a condition (E4, round 4's `caughtUp()` and
`forceFlush()`), and a batcher (logging sinks, logging shutdown, telemetry
export). Each is a mini function in `src/receiver/mini/` with a main method;
`scan` and `batch` are `operator`s, and `firstWhere` is `filter` plus one
subscription.

- **`scan(self, { initial, step })`** sends `step(accumulated, value)` after
  each value and never sends `initial`, as RxJS's `scan` does: a
  subscriber hears nothing until a value arrives, so a fold over an empty
  stream sends only its end. The accumulated value is the output's own
  state (as `distinct`'s last value is), so each receiver `scan` returns
  folds from `initial` on its own. The end passes through; a throwing
  `step` ends the output `Panicked`, as `map` does. Named options, since it
  takes two things; `seed` and `reducer` were passed over for the words an
  array's `reduce` and the glossary use.
- **`firstWhere(self, predicate)` settles a `Vow<Outcome<Result<T, R>>>`**:
  `Ok(Ok(value))` for the first value that passes, `Ok(Err(end))` when the
  stream ends first (its end as is: `Done`, `Closed({ by })`, or
  `failFast`'s `Err`), and `Panicked(payload)` for a panic upstream or a
  throwing predicate. That is the shape fallible work under a boundary
  has (`catchUnwind`'s, machine's `send`): the panic outermost, so it is
  never mistaken for an end, and the end kept, not flattened into `None`.
  `Vow<Option<T>>` was ruled out (it loses the end and has nowhere to put
  a panic), and so was `Vow<Result<T, Outcome<R>>>` (a panic nested inside
  an `Err`). A type-guard overload narrows, as `filter`'s does.
- **It is `filter` plus one subscription**, not an operator: it subscribes
  to `filter(self, predicate)` (so a throwing predicate is `filter`'s
  panic, reported once, and arrives as the view's `Panicked` end), and on
  the first value closes its subscription and the view before settling,
  so what the `Vow` wakes finds the source free. It hears only what comes
  after the call: the dogfood pattern's "already holds" check stays the
  caller's, since a receiver keeps no current value.
- **Main hands out main values** (R7): main's `firstWhere` is hand-written
  beside `failFast` and borrowed as a method, settling a main `Vow` of a
  main `Outcome` of a main `Result`. Listing `Result` among the receiver's
  gen-main `wraps` instead was tried and refused: `failFast`'s
  `Receiver<T, Result<…>>` would then need a mapper for the end.
- **`batch(self, { size, wait, scheduler, flushes })`** sends non-empty
  `readonly T[]`s, flushing once a batch holds `size`, once its first value
  has waited `wait` on the passed-in `Scheduler`, whenever `flushes` sends
  (any value; its end is ignored), and at the end. It is round 2's three
  hand-written batchers as one operator.
  - **Every bound is optional**, typed so that `wait` and `scheduler` come
    together (`BatchBounds & (BatchTimer | NoBatchTimer)`). Round 2 used
    `size` alone (logging shutdown) and all three (logging sinks, telemetry
    export), so none is required; with no bound at all the one batch is
    everything, sent at the end, which falls out rather than being refused.
  - **The timer starts at a batch's first value**, as all three hand-written
    ones did, so a value waits at most `wait` and a quiet stream schedules
    nothing; any flush cancels it.
  - **The end flushes first, whatever it is** (after R11: in the observer's
    `Ended` arm, never in `release`): `Done`, `Closed`, `failFast`'s `Err`,
    and `Panicked` too. Unlike `debounce`, whose waiting value was meant to
    be superseded, a batch holds values the source already sent, and a log
    shipper needs them most when things go wrong. Closing the output drops
    what it holds, since nobody is listening. `release` cancels the timer
    and closes the subscription to `flushes`.
  - **Bad bounds panic when `batch` is called**, not at the first value:
    `nun/InvalidBatchSize` (not a whole number of at least 1) and
    `nun/InvalidBatchWait` (negative or not finite, which the scheduler's
    `nun/InvalidDelay` would only report later, as the output's panic).
  - `flushes` is subscribed in `start`, last, as `operator` asks; it is any
    `Receiver<unknown, unknown>`, so any stream (a page-hide event, a
    shutdown signal) can ask.
- **Confirmed by the owner (2026-12-12, #341):** a `Panicked` end flushes a
  held batch, unlike `debounce`; a bound-less `batch` is allowed, and sends
  one batch at the end; `firstWhere` has no cancel of its own: close the
  receiver, which settles `Ok(Err(Closed({ by: "receiver" })))`; and the
  names `{ initial, step }` and `flushes` stand.

