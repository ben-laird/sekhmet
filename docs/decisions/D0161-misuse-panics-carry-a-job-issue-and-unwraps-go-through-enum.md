---
id: D161
title: 'Misuse panics carry a `job/…` issue, and unwraps go through enum''s guards'
status: accepted
date: 2026-12-03
decision-makers: []
scope: job
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["job#20"]
---

# D161: Misuse panics carry a `job/…` issue, and unwraps go through enum's guards

Part of [#164](https://github.com/ben-laird/sekhmet/issues/164)'s step 4,
which makes every sekhmet panic carry an `@sekhmet/issue` issue as its cause.

- **Unwraps.** `JobEnd`'s, `JobEvent`'s and `GraphError`'s `expect…` and
  `unwrap…` call enum's `assertIsolated` with their message, so a failed
  unwrap raises `enum/UnexpectedVariant` (value `{ expected, actual, cause }`,
  the payload found as `cause`) like every other unwrap in sekhmet. There are
  no per-package unwrap codes. The messages are unchanged.
- **Misuse panics** are raised with `raiseToPanic`:

  | Code                      | Issue message                                                                        | Value                                              |
  | ------------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------- |
  | `job/NonPlainPlan`        | A job's plan must return a plain object.                                             | `NonPlainPlanInfo` (`{ job, plan }`)               |
  | `job/UndeclaredGuardRead` | A guard read a need it didn't declare in its reads.                                  | `UndeclaredGuardReadInfo` (`{ job, guard, read }`) |
  | `job/StepAfterFinish`     | A step was called after its job finished.                                            | `StepAfterFinishInfo` (`{ job }`)                  |
  | `job/CleanupAfterDispose` | A cleanup was registered after the job's cleanup started.                            | `CleanupAfterDisposeInfo` (`{ method }`)           |
  | `job/NotDisposable`       | cleanup.use() was given a value with neither Symbol.asyncDispose nor Symbol.dispose. | `NotDisposableInfo` (`{ method: "use" }`)          |

  The issue's message holds no runtime values; the panic keeps today's
  message, which names the job, step, guard or method. The panic is named
  after the code (`Panic (job/NonPlainPlan)`, was `Panic (NonPlainPlan)`).
  The value records are named `…Info`, as workflow's are (owner,
  2026-12-04): `NonPlainPlanCause`, `UndeclaredGuardReadCause`,
  `JobMisuseCause` and `CleanupMisuseCause` became `NonPlainPlanInfo`,
  `UndeclaredGuardReadInfo`, `JobMisuseInfo` and `CleanupMisuseInfo`, with
  no aliases. `UndeclaredGuardReadInfo` is also `GraphError`'s
  `UndeclaredGuardRead` payload, so the rename reaches that API, and the
  earlier decisions' `…Cause` names for these four are history.
- **Each code has its own `<Code>Info`** (owner, 2026-12-04, #164's
  "Conventions from the wave-2 review"): `JobMisuseInfo` became
  `StepAfterFinishInfo`, and `CleanupMisuseInfo` split into
  `CleanupAfterDisposeInfo` and `NotDisposableInfo`. A record is exported
  only when callers read it: no guard narrows to the misuse records and no
  doc shows reading them, so `NonPlainPlanInfo`, `StepAfterFinishInfo`,
  `CleanupAfterDisposeInfo` and `NotDisposableInfo` are internal, while
  `UndeclaredGuardReadInfo` stays exported as `GraphError`'s payload. So
  that one enum reads one way, `GraphError`'s other payloads take `…Info`
  too: `DuplicateNameCause`, `DuplicateKeyCause` and `CycleCause` became
  `DuplicateNameInfo`, `DuplicateKeyInfo` and `CycleInfo` (decision 17's
  names are history).
- **Building a panic's message never throws** (owner, 2026-12-04): a job,
  step, guard or read name an untyped caller passed as a Symbol or a hostile
  object is described with panic's `describeThrown` in the
  `job/NonPlainPlan`, `job/UndeclaredGuardRead` and `job/StepAfterFinish`
  messages, so the misuse still raises its `Panic`. The same description
  names a job's identity symbol (so `job()` accepts such a name), the
  built-in guards' `describe` text (`succeeded`, `failed`, `succeededWith`,
  including `succeededWith`'s own `describe`), and `failFast`'s abort
  reason. Nothing else is claimed: other uses of a name (events, reports)
  and whether an abort reason should be a `Panic` are
  [#307](https://github.com/ben-laird/sekhmet/issues/307).
- Job has no guard recognizing its own panics, so none changes.
- **`catchFailure` re-narrows with enum's `assertEliminated`** (owner,
  2026-12-04), in mini and in the main gen-main writes for its return
  mapper, so a `Failed` left after the mapping, which can't happen, raises
  `enum/ForbiddenVariant` rather than a bare `Unreachable` panic. Ruled out:
  a `job/…` code (gen-main's template is generic) and workflow's
  `unreachable` (a compile-time check, and job doesn't depend on workflow).
  Job's source no longer imports `@sekhmet/panic`.

