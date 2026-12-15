---
id: D165
title: 'Lifetime''s panics carry issues (owner, 2026-12-03, #164)'
status: accepted
date: 2026-12-03
decision-makers: []
scope: lifetime
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["lifetime#4"]
---

# D165: Lifetime's panics carry issues (owner, 2026-12-03, #164)

Every panic lifetime raises has an `@sekhmet/issue` issue as its cause, per
[#164](https://github.com/ben-laird/sekhmet/issues/164)'s step 4, and only
`Panic`s are thrown.

- **Unwraps:** `Phase`'s, `Registration`'s and `SetupEnd`'s `expect…` and
  `unwrap…` call enum's `assertIsolated` with their message, so a failed
  unwrap is `Panic (enum/UnexpectedVariant)` with
  `{ expected, actual, cause? }`, as every other enum's is. There are no
  lifetime unwrap codes.
- **Codes,** each an issue with stable wording, no runtime values in its
  message, and the facts as its value:
  - `lifetime/NoDisposeCause`: `using` met a lifetime with no dispose cause;
    value `NoDisposeCauseInfo`, `{ lifetime }`, with a hint to pass one or adopt it.
  - `lifetime/AsyncCleanupUnderUsing`: sync `using` met an async cleanup;
    value `AsyncCleanupUnderUsingInfo`, `{ lifetime }`, so a handler can still wait for its `ended`.
  - `lifetime/SetupTeardownFailed`: `init` panicked and setup's teardown
    failed too; value `SetupTeardownFailedInfo` (`{ init, teardown }`, what the
    cause was). The panic's message describes `init`'s panic with panic's
    `describeThrown`, which never throws. It is made with `toPanic`, not raised: `start`
    resumes it into the boundary, which records it as already reported.
  - `lifetime/CleanupsFailed`: see below.
- **Each value is a `<Code>Info` record** (owner, 2026-12-04, #164's
  conventions from the wave-2 review): `SetupTeardownFailedInfo` (was
  `SetupTeardownFailure`) and `CleanupsFailedInfo` are exported, since a
  guard narrows to the first and the docs read both;
  `NoDisposeCauseInfo` and `AsyncCleanupUnderUsingInfo` stay internal,
  since no caller is shown reading them. No aliases (pre-1.0).
- **`isSetupTeardownPanic` reads the code** (#276): `instanceof Panic`, then,
  inside a `try`/`catch`, `readIssue(payload.cause)`'s code and the value's
  fields and types (`init` a `Panic`, `teardown` an array of them). It
  narrows to `Panic<Issue<SetupTeardownFailedInfo>>` with the mini `Issue`. The
  private `SetupTeardownPanic` class is gone, and so is the promise that a
  hand-built panic never passes: one with the code and the facts' shape
  does, and that is accepted. _(Superseded by
  [decision 6](D0167-setupteardownfailedinfo-replaces-the-guard-owner-2026-12-13.md):
  `setupTeardownFailedInfo` recognizes it the same way and hands out the
  info.)_
- **Several failures at the `using` boundary are one panic** (owner,
  2026-12-03): one failure is still thrown as it is; several are one
  `Panic (lifetime/CleanupsFailed)` whose issue's value is a
  `CleanupsFailedInfo`, `{ panics }`, in the order the cleanups ran (release
  order). The old `SuppressedError` chain nested them the other way, the
  latest-run panic outermost; the list reads as the end report does, first
  failure first. The panic's message counts them; the issue's doesn't. The
  `SuppressedError` ponyfill is deleted.
  - **The engine's own `SuppressedError` stays:** when a `using` body throws
    and disposal throws too, the language combines the two. Lifetime doesn't
    build it; a panic boundary wraps it as a foreign throw.
  - **The value has no `cause` key:** `render` follows `value.cause` as the
    caused-by chain, and the lifetime's end cause is not why its cleanups
    failed.
- **Out of scope:** the foreign-throw wrappers (`InitFailed`,
  `CleanupFailed`, `CauseMappingFailed`, `ListenerFailed`) keep the raw value
  as their cause
  ([decision 3](D0164-a-foreign-throw-keeps-lifetime-s-name-2026-11-30.md)).
- **Pinned** in `lifetime.test.ts`, `resource.test.ts`, `teardown.test.ts`
  and each feature's `unwrap.test.ts`.

