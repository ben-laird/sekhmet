---
id: D87
title: 'The breaker''s panics carry an issue (owner decided, 2026-12-03)'
status: accepted
date: 2026-12-03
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
aliases: ["breaker#21"]
---

# D87: The breaker's panics carry an issue (owner decided, 2026-12-03)

Part of [#164](https://github.com/ben-laird/sekhmet/issues/164)'s step 4:
every panic the breaker raises is a `Panic` whose cause is an
`@sekhmet/issue` issue, so a report names a stable code and the facts.

- **Unwraps raise enum's issue.** `BreakerState`'s, `BreakerEvent`'s and
  `GuardError`'s `expect…` and `unwrap…` call enum's `assertIsolated` with
  their message: a failed one throws `Panic (enum/UnexpectedVariant)` with
  the caller's (or the default) message, and facts
  `{ expected: [kind], actual: self, cause?: payload }`. There is no
  breaker code for an unwrap; before, the cause was the enum itself.
- **`breaker/InvalidRetryTimes`:** `retry` given a `times` that isn't a
  non-negative integer. Issue message "retry's times must be a
  non-negative integer.", value `{ times }`. The panic's message names the
  count with `@sekhmet/panic`'s `describeThrown`, which never throws, since
  one from untyped code may be a Proxy or have a throwing `toString`.
- **`breaker/MissingRecovery`:** `firstOf` reached an index it holds no
  recovery at, which only a list with a hole (past the types) can cause.
  Issue message "firstOf has no recovery at an index it tries.", value
  `{ index, count }`. It was named `Unreachable`, a name for no breaker
  concept.
- **Dependency:** the breaker imports `@sekhmet/issue`'s mini subpaths
  again (`issue`, `raiseToPanic`), only to describe these panics; the guard
  still knows nothing of issues (decision 20).
- **Pinned** in `src/recovery/mini/combinators.test.ts` and each enum's
  `unwrap.test.ts`.

