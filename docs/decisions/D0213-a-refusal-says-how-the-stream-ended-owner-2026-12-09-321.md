---
id: D213
title: 'A refusal says how the stream ended (owner, 2026-12-09, #321; amends D3)'
status: accepted
date: 2026-12-09
decision-makers: []
scope: nun
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: [D190]
amended_by: []
tags: []
aliases: ["nun R16"]
---

# D213: A refusal says how the stream ended (owner, 2026-12-09, #321; amends D3)

Dogfooding found that a producer that finished and one that closed got the
same refusal: after `done()`, `send` returned `Err({ by: "sender" })`, as
after `close()`. The refusal's type, `Closing`, could only say "closed",
so after `done()` it misreported why a send was refused.

- **`send` and `done` return `Result<void, Ending>`:** `Err(Done())` after
  `done()` (a second `done()` included), `Err(Closed({ by }))` after a
  close by the sender or the receiver. A channel's stream ends only those
  ways, and the refusal is the same `Ending` its subscribers heard. Main
  hands out a main `Result` of a main `Ending`, mini a mini one. Keeping
  `Result<void, Closing>` was ruled out.
- **Made at the source.** The kernel refuses a delivery after the end with
  the `Outcome` it ended with; the channel's `deliver` now hands back that
  outcome's `Ending` as it is (the node of main's `channel` holds main
  `Ending`s already), where it used to fold `Done` into `{ by: "sender" }`.
  `Deliver<T>` returns `Result<void, Ending>` in both forms, and main's
  `send` and `done` call main's own `deliver` with main signals, with no
  conversion of the refusal.
- **A `Panicked` end can't reach a channel's node:** only its views deliver
  into it, and each ends it `Ok`. Were one to, the refusal resumes the
  panic (Outcome's `resume`) instead of inventing an `Ending`.
- **`Closing` stays,** as `Closed`'s payload `{ by }`, read by `closed`,
  `isClosedAnd` and the unwraps. It left the sender's surface.

