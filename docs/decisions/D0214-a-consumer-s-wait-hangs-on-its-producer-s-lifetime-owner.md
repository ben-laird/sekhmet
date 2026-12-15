---
id: D214
title: 'A consumer''s wait hangs on its producer''s lifetime (owner, 2026-12-09, #331)'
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
aliases: ["nun R17"]
---

# D214: A consumer's wait hangs on its producer's lifetime (owner, 2026-12-09, #331)

Dogfooding a logging framework found a silent hang at shutdown (#313's L1):
an app adopted its log sender, then deferred a wait for its shipper (a
`for await` over `values()`) on its own lifetime. Teardown runs last in,
first out, so the wait ran first and awaited a close that only the
sender's cleanup, next on the stack, would send. The end report never
came. The README's workaround, "defer a consumer's wait before adopting
its sender", depended on registration order, and the natural order to
write it in was the one that hung.

- **No new API; a rule that doesn't depend on order.** Hang the wait on the
  producer's lifetime: `sender.lifetime().defer(async () => void (await
  shipper))`. Since R11 a view delivers its close on its lifetime's
  `ending`, before its cleanups, so the wait runs after the loop has heard
  the end, whether the app adopts the sender before or after the `defer`.
  Only a wait on the app's lifetime hangs.
- **Proven first.** `packages/nun/tests/consumer-shutdown.test.ts` pins
  both orders shutting down cleanly with the last record shipped, and the
  original shape (the wait on the app's lifetime after adopting) still
  pending after everything runnable has run, released by closing the
  sender by hand.
- **Ruled out:** a "drained" signal (a cleanup awaiting it, registered
  before the close, still deadlocks), an adoptable consumer lifetime (the
  rule above with more machinery), and a helper (more API for one line of
  `defer`).

