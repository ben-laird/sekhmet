---
id: D85
title: 'BreakerEvent''s kinds are PascalCase (owner decided, 2026-11-30)'
status: accepted
date: 2026-11-30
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
aliases: ["breaker#19"]
---

# D85: BreakerEvent's kinds are PascalCase (owner decided, 2026-11-30)

Supersedes the lowercase event kinds of the [Given](../design/breaker.md#given-owner-2026-11-21)
(2026-11-21) and decision 18's `BreakerEvent` bullet. The variant-name rule
(the patterns skill, "A variant has one name", #110) now covers predicates and
unwraps too, and the owner renamed the kinds so the event conforms, with
no aliases (the breaker is unpublished):

- **Kinds and constructors:** `success`, `failure`, `probe`, `trial` and
  `release` become `Success`, `Failure`, `Probe`, `Trial` and `Release`,
  as kinds (the machine table's keys and `BreakerSpec`'s accepted events)
  and as constructors. The predicates (`isSuccess`, `isFailureAnd`, …)
  already used the variant names and are unchanged. `Admission.through`'s
  `"closed"` and `"trial"` are values, not kinds, and stay lowercase.
- **Accessors:** `success`, `failure` and `release`, each `Some` of its own
  variant's admission, replace `admission`, which read any of the three.
  An accessor is never named for the payload, and nothing outside the
  event's own tests read `admission`: the breaker matches on the event.
- **Unwraps:** `expectAdmission`, `unwrapAdmission`, `unwrapAdmissionOr`
  and `unwrapAdmissionOrElse` become a set per variant that holds an
  admission: `expectSuccess`, `unwrapSuccess`, `unwrapSuccessOr`,
  `unwrapSuccessOrElse`, and the same for `Failure` and `Release`.
- **Pinned** in `src/event/mini/core.test.ts`, `accessors.test.ts` and
  `unwrap.test.ts`, and `src/event/main/mod.test.ts`.

