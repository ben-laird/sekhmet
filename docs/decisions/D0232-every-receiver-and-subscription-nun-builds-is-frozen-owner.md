---
id: D232
title: 'Every receiver and subscription nun builds is frozen (owner, 2026-12-14, #362)'
status: accepted
date: 2026-12-14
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
aliases: ["nun R33"]
---

# D232: Every receiver and subscription nun builds is frozen (owner, 2026-12-14, #362)

R32 froze the senders nun builds, but not its receivers or
subscriptions. A review of #362 found that one holder of a shared
receiver could `Object.defineProperty(receiver, "subscribe", …)`, or
assign `receiver.meta = …`, and every other holder then called the
planted method or read the planted `meta`; a subscription and its
`ended` signal were open the same way. The owner's decision
(2026-12-14): freeze them, as R32 did for senders.

- **Every receiver nun builds is frozen,** both forms and every kind:
  channels, operator outputs, presence streams and main views
  (`Receiver.fromMini`). A receiver's constructor takes only params nun
  makes (R32), so nun builds every receiver, and freezes it where it
  builds it, once a main receiver's `meta` is set.
- **Every subscription is frozen,** both forms, and so is its `ended`
  signal, which nun makes for that subscription alone.
- `packages/nun/tests/sealed-views.test.ts` pins it ("a holder can't
  plant a method or a meta on a shared receiver or subscription"; it
  failed before), and the reach walk in `src/kernel/seal.test.ts` stays
  green.

