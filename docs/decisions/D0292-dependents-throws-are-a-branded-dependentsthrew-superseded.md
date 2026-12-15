---
id: D292
title: Dependents' throws are a branded DependentsThrew (superseded)
status: superseded
date: 2026-11-28
decision-makers: []
scope: vow
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: [D293]
amends: []
amended_by: []
tags: []
aliases: ["vow#3"]
---

# D292: Dependents' throws are a branded DependentsThrew (superseded)

_Superseded by
[decision 4](D0293-whoever-resolves-a-vow-routes-each-dependent-s-throw.md) on
2026-11-28 (#125): the brand never shipped. Decided by the owner earlier the
same day._

- **When dependents throw, `resolve` throws vow's own `AggregateError`,**
  `DependentsThrew`, holding each throw unchanged, in the order the
  dependents ran. It is still an `AggregateError`.
- **A `DependentsThrew` built by anyone is treated the same.** The package
  exports the `DependentsThrew` type and the guard `isDependentsThrew` (a
  private brand, so the check runs no Proxy trap), but no constructor. The
  class is still reachable through a wrapper's `constructor`, and the owner
  chose not to seal it (2026-11-28): errors get no special protection, and
  code shouldn't care who made one. A user's plain `AggregateError`, or one
  merely named `DependentsThrew`, is never one.
- **A boundary reads `errors` defensively.** A wrapper whose entries are
  empty or not an array (emptied, replaced, built by hand) is reported
  itself, so no report is lost and `catchUnwind` never throws reading it.
- **The brand is per copy of the package.** An app with two copies of
  `@sekhmet/vow` has two brands. A wrapper from the other copy's vow fails
  this copy's check, so a boundary built on this copy reports it whole, and
  a payload in it that was already reported can be reported twice. Keep one
  copy of the package for report-once to hold.
- **A panic boundary unpacks it:** `@sekhmet/panic`'s `catchUnwind` reports
  each entry on its own, on its sync and its async path, flattening nested
  ones, with report-once dedup per entry. A user's own `AggregateError` stays
  one payload.

Why: when code resolves a vow itself on someone else's stack (waking a
waiter), `resolve` threw a fresh `AggregateError`, and `catchUnwind` reported
that wrapper. A dependent that rethrew an already-reported payload
(unwrapping a `Panicked`) was then reported twice, since the runtime's
report-once record never saw the payload itself. A plain `AggregateError`
couldn't be unpacked safely, since a user may throw one as a single payload.

Why the brand was rejected:

- **It gave one error class special treatment.** A boundary behaved
  differently depending on which class built an error, which the owner ruled
  out: code must never care who made an error.
- **It was forgeable.** The class was reachable through a wrapper's
  `constructor`, and sealing it would have given errors special protection,
  which the owner declined. A hand-made or tampered wrapper then needed a
  defensive read of `errors` in the boundary.
- **It broke with two copies of the package.** Each copy of `@sekhmet/vow`
  had its own brand, so a wrapper from the other copy was reported whole, and
  a payload in it could be reported twice.
- **It treated the symptom.** The root cause was bundling: `resolve` made a
  new object that hid the identities report-once needs. Unpacking that object
  afterwards fixed the effect, not the cause.

