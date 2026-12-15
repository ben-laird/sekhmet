---
id: D80
title: 'The breaker''s enums get the full `Option`-style set (owner decided, 2026-11-24)'
status: accepted
date: 2026-11-24
decision-makers: []
scope: breaker
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["breaker#14"]
---

# D80: The breaker's enums get the full `Option`-style set (owner decided, 2026-11-24)

Beside their cores and predicates
([decision 13](D0079-the-breaker-s-enums-are-structured-like-option-owner-decided.md)),
`BreakerState`, `BreakerEvent` and `GuardError` have what `Option` and
`Result` have, laid out the same way (`accessors.ts`, `unwrap.ts`,
`transform.ts`), each with its own export path:

- **Accessors**, named for what the variant holds, as an `Option`:
  `count`, `since` and `trials` (`BreakerState`); `admission`
  (`BreakerEvent`, for `success` or `failure`); `error` and `details`
  (`GuardError`). _Superseded by
  [18](D0084-accessors-are-named-after-their-variant-owner-decided-2026.md)
  (2026-11-30): `BreakerState`'s and `GuardError`'s accessors are named
  after their variants._
- **Unwraps**, per variant that holds a value:
  `expect…`/`unwrap…`/`unwrap…Or`/`unwrap…OrElse` for `Closed`, `Open` and
  `HalfOpen`; for `Admission` (either result event); for `Failed` and
  `Blocked`. The `…OrElse` fallback is given the whole value;
  `unwrap…` panics with `"<Enum> unwrap<Variant> failed!"`.
- **Transforms** where a variant's type is a type parameter:
  `mapFailed` and `mapBlocked` on `GuardError` (its main class's mappers).
  `BreakerState` and `BreakerEvent` hold fixed types, so a `map` would
  only return the same type; none is added.
- **Pinned** in each feature's `accessors.test.ts`, `unwrap.test.ts` and
  `transform.test.ts`.

