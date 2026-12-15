---
id: D220
title: 'A virtual scheduler steps by time, and settles async work (implementer, confirmed by the owner 2026-12-12, #339; amends P16)'
status: accepted
date: 2026-12-12
decision-makers: []
scope: nun
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: [D249]
amended_by: []
tags: []
aliases: ["nun R23"]
---

# D220: A virtual scheduler steps by time, and settles async work (implementer, confirmed by the owner 2026-12-12, #339; amends P16)

Round 4 of the dogfood (a telemetry framework) found one gap with three
faces. `run()` drains every queued timer before any continuation after an
`await` runs, so async code read the wrong time (S1: a `sleep(30)` read
100 with an unrelated 100 ms timer queued); a timer async code scheduled
after an `await` was missed (E3); and a timer that re-arms itself, as every
periodic collector does, made `run()` never return (M2). `pending()` (#325)
was the other half of P16's testing story.

- **Four drives, on two axes.** How far: until the queue is empty (`run`)
  or up to a time (`advanceBy(ms)`). How: synchronously, or with promise
  continuations running between tasks (`runAsync()`,
  `advanceByAsync(ms)`). Each async drive returns a `Promise<void>`, a
  different return type, so it is its own method, not an option on the
  sync one (a choice that changes what a function returns is two
  functions). The `…Async` suffix follows the fake-timer libraries test
  authors know (`tick`/`tickAsync`, `runAllTimers`/`runAllTimersAsync`).
  `settle()` and `run({ until })` were considered: `settle` names the
  mechanism, not what the call does to the clock, and `until` would make
  one method two (it moves an idle clock, `run` doesn't).
- **`advanceBy(ms)` is relative and moves an idle clock.** It runs every
  task due at or before `now() + ms` in `(at, order)` order, each at its
  own time, including tasks scheduled within the span, then sets the
  clock to `now() + ms` even if nothing was due, so "50 ms later" means
  the same thing whatever is queued. A span is one number whose meaning
  the name gives, so it's positional. It must be finite and not negative,
  or it panics with a `nun/InvalidAdvance` issue (a separate code from
  `nun/InvalidDelay`, whose wording is about a task's delay). There is no
  absolute `advanceTo(time)`: `advanceBy(time - now())` covers it.
- **An async drive waits a macrotask turn before the first task and after
  each one.** The runtime drains the whole microtask queue before any
  macrotask runs, so every continuation a task woke has run, however deep
  its chain of `await`s; a fixed count of `await Promise.resolve()` would
  cover only chains up to that depth. The turn before the first task picks
  up timers that async code schedules after an `await` before the drive
  starts (E3). The turn is passed in, `new VirtualScheduler({ turn })`,
  as the clock is; the default, `macrotaskTurn` (exported, so a custom
  turn can wrap it), is a message on a fresh `MessageChannel`, both
  ports closed once it arrives, not `setTimeout(0)`: runtimes clamp a
  timer to a millisecond or more (measured on Deno 2: 1,000 turns took
  2,360 ms with `setTimeout(0)` and 10 ms with messages; browsers clamp
  nested timers to 4 ms). `MessageChannel` is on every runtime nun
  targets; the compat suites passed on Node, Bun and workerd. Only the
  virtual clock moves: a continuation that waits on real I/O isn't
  covered, and its dependency needs a fake on the virtual scheduler.
- **Every drive is bounded** by `VIRTUAL_TASK_LIMIT` (10,000) tasks per
  call. Past it, a drive panics (an async one rejects) with a
  `nun/RunawayTimeline` issue, before running the next task, which stays
  queued for `pending()` to show. A stepping drive is bounded by time too,
  but a timer that re-arms with a delay of 0 never lets time move, so the
  count bounds them all. A timeline meant to be long is driven in steps,
  each call with a budget of its own; the limit is a constant, not an
  option, until a test needs more in one call.
- **`run()` is unchanged for a timeline that ends,** and still synchronous.
  The one change: a timeline that never ends now panics with
  `nun/RunawayTimeline` instead of hanging (M2). A hang is never what a
  test wants, and the package is pre-1.0. Its contract for S1 and E3 is
  documented instead: a synchronous drive finishes before any
  continuation runs.
- **The `Scheduler` interface and `realScheduler()` are unchanged.** The
  drives are the `VirtualScheduler`'s own; nothing in nun calls them, and
  no module holds state (the limit is a constant).
- **Confirmed by the owner (2026-12-12, #339):** `run()` panics with
  `nun/RunawayTimeline` on a timeline that never ends; the names are
  `runAsync` and `advanceByAsync`, with no `advanceTo`; the task limit is
  a fixed constant; and the async drives' turn is injected through the
  constructor's `turn` option, with the `MessageChannel` turn
  (`macrotaskTurn`) as the default, rather than hard-coded.

_Amended (owner, 2026-12-13, #113): the default turn checks that a message
is a macrotask._ The claim above that the compat suites passed on workerd
was wrong: there, `macrotaskTurn`'s own test failed, and a drive could move
the clock with continuations still pending. workerd dispatches a
`MessageChannel` message as a microtask queued by `postMessage`. Probed
under Miniflare (compatibility date 2026-07-30), the message arrived after
a chain of one `await` but before chains of two, three or a hundred, while
`setTimeout(0)` waited out a hundred, unclamped, and `setImmediate` is
absent. The owner chose detection by behavior over `setTimeout(0)`
everywhere (which gives up the speed above) and over sniffing the runtime:

- **`macrotaskTurn` became `defineMacrotaskTurn()`,** which makes a `Turn`.
  The turn remembers what it found, and that memory lives in the turn
  function, never in module state, so it has to be made. The rename makes
  the call visibly a factory: `await macrotaskTurn()` on a function that
  returns a function would compile, resolve at once, and wait for nothing.
  Each `VirtualScheduler` built without a `turn` makes its own.
- **Each turn checks the message.** Before posting it, the turn starts a
  sentinel two promise links long. When the message arrives, a macrotask's
  arrival finds it finished. A microtask dispatch queued by `postMessage`
  comes after the first link and before the second, so one link would pass
  the check on workerd. If the sentinel hasn't finished, the turn finishes
  with `setTimeout(0)`, which waits out the whole chain, and the turn
  function uses `setTimeout(0)` from then on. Without `MessageChannel`, it
  uses `setTimeout(0)` from the start.
- **The constructor's `turn` option stays,** for wrapping a made turn (to
  count turns) or replacing it.
- **The compat suites pass on all six runtimes** (Node, Bun, Chromium,
  Firefox, WebKit and workerd), the 100-deep turn test included.

