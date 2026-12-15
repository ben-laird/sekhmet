---
id: D237
title: '`Closer` is `"sender" | "receiver"` (owner, 2026-11-24)'
status: accepted
date: 2026-11-24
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
aliases: ["nun P4"]
---

# D237: `Closer` is `"sender" | "receiver"` (owner, 2026-11-24)

_Owner-decided._ The prototype first kept a `"channel"` closer, reserved for
channel disposal (decision 4), though decision 12 hands out no channel to
dispose and nothing emitted it. The owner dropped it for v1:
`Closer = "sender" | "receiver"`.

- **Tearing a channel down** is closing both views, or adopting both into
  one `Lifetime` and ending that.
- **`"channel"` returns** if channels become named or get a handle of their
  own (both deferred).

