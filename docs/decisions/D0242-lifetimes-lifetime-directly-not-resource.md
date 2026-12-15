---
id: D242
title: 'Lifetimes: `Lifetime` directly, not `Resource`'
status: accepted
date: 2026-12-08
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
aliases: ["nun P9"]
---

# D242: Lifetimes: `Lifetime` directly, not `Resource`

_Confirmed by the owner (2026-12-14, #373)._

Each view and subscription is a `new Lifetime(...)`, owned by nothing, with
its `lifetime()` exposed so you can adopt it into a tree of your own (tested
with a subscription). `Resource` doesn't fit: making a node can't fail and is
synchronous, and `Resource.start` returns a `Vow` of an `Outcome` of a
`Lifetime` (`Panicked` when `init` panics), which would turn `channel()`'s
`{ sender, receiver }` into a vow of an outcome.

- A sender's and a receiver's cause is a `Closer`: closing ends the lifetime
  with `"sender"` or `"receiver"`, and the cleanup delivers
  `Closed({ by: cause })`. (Superseded by F9: a view's cause is `undefined`
  and its closer fixed; since R11 the close is delivered on `ending`, not
  by a cleanup.) Ending a view's lifetime with another closer
  (through `lifetime().end(...)`, or a parent's `fromParent`) closes it with
  that `by`.
- A subscription's cause is its `SubscriptionStatus`: `Ended(terminal)` when a
  terminal reaches it, `Unsubscribed()` when it is closed. The type admits
  `Active`, which nothing ends with; a narrower cause type would be a second
  enum overlapping the status.
- `using` works on all three (`Symbol.dispose` is installed only where the
  runtime has it, as `@sekhmet/lifetime` does).

