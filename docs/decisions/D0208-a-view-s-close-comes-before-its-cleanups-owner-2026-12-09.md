---
id: D208
title: 'A view''s close comes before its cleanups (owner, 2026-12-09, #313, #314)'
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
aliases: ["nun R11"]
---

# D208: A view's close comes before its cleanups (owner, 2026-12-09, #313, #314)

A view registered its close delivery as a lifetime cleanup when nun built
it (the sender's constructor `defer`red it, and `receiverOf` too, with an
operator's `release` deferred after it). Cleanups run last in, first out,
so anything a user deferred on a view's lifetime ran **before** its close:
`receiver.lifetime().defer(() => sender.close()); receiver.close()` made
subscribers hear `Closed({ by: "sender" })`, directly and through `map`
(#313's G3). And an operator's `release` ran before the close was
delivered, so a `sink.send` in it reached subscribers after `close()`,
while on an end the same `send` was dropped (#314).

- **G3:** a view delivers its close on its lifetime's `ending` signal,
  which dispatches as the lifetime starts ending, before the teardown
  stack runs. No cleanup on the view's lifetime, nor a child adopted into
  it, can pre-empt the close, whatever the registration order, so
  subscribers hear the closer who actually closed. No change to
  `@sekhmet/lifetime` was needed.
- **#314:** a view ending by a close behaves like one ending by an end: the
  close is delivered first, then `release` runs, registered as the view's
  first cleanup so it runs last, with the node ended and the sink inert. A
  `send` from `release` is dropped on both paths, so no value arrives
  after `close()`. `OperatorSink.send` stays `void`; `release` is cleanup
  only, and a flush belongs in the observer's `Ended` arm.
- **A throw while delivering the close goes to the panic hook (owner,
  2026-12-09).** Delivered on `ending`, the close runs under the dispatch
  signal's panic boundary, so a throw from a view's `deliver` is reported
  through the runtime's hook, not as a panic in the lifetime's end report.
  nun's own delivery never throws, so such a throw is an unexpected bug, and
  the hook is where unexpected bugs are reported.
- **F8** stays as documented: `using` (and `adopt`) order still picks the
  closer, since each view's close is delivered when its own lifetime ends.
- **L1** moved to #331, settled by R17.

