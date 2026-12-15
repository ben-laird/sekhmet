---
id: D184
title: '`Rejection` gets the full `Option`-style set (owner decided, 2026-11-24)'
status: accepted
date: 2026-11-24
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
aliases: ["machine#17"]
---

# D184: `Rejection` gets the full `Option`-style set (owner decided, 2026-11-24)

Beside its core and predicates, `Rejection` has what `Option` and `Result`
have, laid out the same way (`accessors.ts`, `unwrap.ts`):

- **Accessors:** `unhandled`, `refused` and `stale`, each variant's payload
  as an `Option`, beside `rejectedState`, `rejectedEvent` and `refusal`
  (_dropped by decision 19_).
- **Unwraps, per variant:** `expectUnhandled`/`unwrapUnhandled`/
  `unwrapUnhandledOr`/`unwrapUnhandledOrElse`, and the same for `Refused`
  and `Stale`. The `…OrElse` fallback is given the rejection, so it can
  read whichever variant it is; `unwrap…` panics with
  `"Rejection unwrap<Variant> failed!"`.
- **No transforms:** each payload's type is fixed by the spec, so a `map`
  over one would only return the same type; none is added.
- **Pinned** in `src/rejection/mini/{accessors,unwrap}.test.ts`.

