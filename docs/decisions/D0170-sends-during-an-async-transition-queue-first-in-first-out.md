---
id: D170
title: 'Sends during an async transition queue, first in, first out'
status: accepted
date: 2026-11-21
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
aliases: ["machine#3"]
---

# D170: Sends during an async transition queue, first in, first out

Events are taken one at a time, in the order sent. An event sent while a
handler is in flight (or from inside a handler or a send's dependent) waits
its turn, and is handled by the state the machine is in when its turn comes,
not the state it was sent in. `isBusy()` says whether one is being handled.

- **Why:** no event is lost, order is kept, and a synchronous machine stays
  synchronous (with nothing queued, a sync handler's send settles at once).
- **Alternative:** reject a send while busy (`Err(Busy)`): simpler, but every
  caller must retry, and re-entrant sends from a handler always fail.
- **Alternative:** run handlers concurrently against the snapshot each was
  sent in, last-writer-wins or compare-and-swap. `sendFrom` already gives
  compare-and-swap per event (decision 6).
- **Deferred** (owner, 2026-11-21): cancellation of queued events, and a
  bound on the queue.

