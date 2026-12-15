---
id: D185
title: Replayed onto main's protocols (2026-11-29)
status: accepted
date: 2026-11-29
decision-makers: []
scope: machine
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["machine#18"]
---

# D185: Replayed onto main's protocols (2026-11-29)

`proto/machine-v2` replays the machine onto main and brings it to main's
rules. No numbered decision changed; each change follows a rule the owner
set for every package:

- **One `catchUnwind`** (#114, #125): handlers run under
  `panics.catchUnwind(handler)`, which adopts a returned promise, and its
  outcome is flattened with `fromCaught` (since #311, not flattened: the
  boundary's `Outcome<Result<…>>` is the send's). The private `guard`
  (`src/boundary.ts`) is gone, and so is machine's own `PanicBoundary`
  alias (`Pick<PanicRuntime, "catchUnwind" | "catchUnwindAsync">`):
  `panics` is `@sekhmet/panic/mini`'s `PanicBoundary`, which the root's
  runtime satisfies. A panic is still reported once and settles the send
  as `Panicked` (decisions 8 and 10).
- **Main values** (#109, decision 15): a send (`Sending<M>`) is a main
  `Vow` (`@sekhmet/vow`) of a main `Outcome`, converted once, as the send
  is made, with `Vow.fromMini`. Internals still build mini vows.
- **Double faults** (a hook that throws while it reports a handler's
  panic) follow main's `catchUnwind` contract. Sync: the
  `Panic (panic/HookFailure)` escapes the call that drained the queue, usually the
  send, and the machine keeps draining: the send settles
  `Panicked(<handler's payload>)`, `isBusy()` clears and later sends
  settle, as `@sekhmet/dispatch` drains its listeners. Async: the send
  settles `Panicked(<handler's payload>)` and the `Panic (panic/HookFailure)`
  escapes as an unhandled rejection. The old `boundary.ts` instead settled
  an async double fault as `Panicked(Panic (PanicHook))`. Pinned in
  `src/machine.test.ts` ("a sync double fault escapes the send, and the
  machine keeps draining"), on the sync path only.
  _A send's dependent that meets a double fault of its own (2026-11-29, a
  breaker policy under its own boundary) is held the same way: its
  `Panic (panic/HookFailure)` passes through the boundary a send settles under,
  never reported again, and escapes once the queue has drained. Pinned in
  "a double fault a send's dependent met escapes once, not reported
  again"._
- **Generated main `Rejection`** regenerated with main's gen-main: its
  `unwrap…OrElse` fallbacks are now given a main `Rejection`.
- **Pinned** in `src/machine.test.ts` ("a send is a main Vow, settled or in
  flight").

