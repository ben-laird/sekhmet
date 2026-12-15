---
id: D211
title: 'A subscription''s `ended` dispatches how it finished (owner, 2026-12-09, #324)'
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
aliases: ["nun R14"]
---

# D211: A subscription's `ended` dispatches how it finished (owner, 2026-12-09, #324)

Dogfooding a logging framework found that a supervisor restarting a
failed console sink could learn of the failure only through a cleanup on
the subscription's lifetime, whose cause is `undefined`, so the cleanup
reached back to `status()`; or through the panic hook, which hears every
panic on the runtime with no link to the sink that failed.

- **`Subscription.ended`**, a one-shot `DispatchSignal` (like `values()`'s
  `ended`, D5, and the lifetime's own `ended`), dispatches once with the
  `FinalStatus`: `Ended(outcome)`, `Ended(Panicked(payload))` included, or
  `Unsubscribed()`. A supervisor writes
  `subscription.ended.whenDispatched((end) => …)`, and the failure is tied
  to its own sink. A listener added later hears it at once. It is a
  `DispatchSignal`, not a `Vow` as `values()`'s is, since the decision's
  `whenDispatched` is a dispatch signal's method.
- **Its payload, `FinalStatus<R>`, is the status, narrowed:** a named
  alias of `Enum<Eliminate<SubscriptionStatusVariants<R>, "Active">> &
  SubscriptionStatus<R>`, the type `eliminate(status, "Active")` narrows
  to, so no new enum (main's alias narrows main's status): the status's predicates, unwraps and (in main)
  methods work on it, and enum's `match` takes it with the `Ended` and
  `Unsubscribed` arms alone. Main's `Subscription` hands out main
  statuses, holding a main `Outcome`.
- **Why a signal, not a typed lifetime cause (F9).** The subscription's
  lifetime stays bare (`Lifetime<undefined, undefined>` then, a plain
  `Lifetime` since #327), so adopting it is
  unchanged. A cause carrying the status would make every adoption supply
  a `fromParent` mapping the parent's cause into it.
- **The panic hook still reports the panic.** `ended` adds a
  per-subscription view; it doesn't replace the hook, which reports
  first.
- **It leads the stream, as the status does (P10, R11).** It dispatches on
  the subscription's lifetime's `ending`, with the status already final,
  so before the lifetime's cleanups (the observer's detach among them),
  before the observer hears an `Ended` signal, and before the receiver's
  presence hears the subscription leave (a count change is a step heard
  after the delivery, R13; on a close outside a delivery, it is heard in
  the detach, a cleanup). A subscription that ends during `subscribe` (an
  already-ended node, R12) has dispatched by the time `subscribe` returns.

