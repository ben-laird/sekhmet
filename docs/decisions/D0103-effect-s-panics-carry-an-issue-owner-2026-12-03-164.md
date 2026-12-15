---
id: D103
title: 'Effect''s panics carry an issue (owner, 2026-12-03, #164)'
status: accepted
date: 2026-12-03
decision-makers: []
scope: effect
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["effect#15"]
---

# D103: Effect's panics carry an issue (owner, 2026-12-03, #164)

Every panic `@sekhmet/effect` raises now has an `@sekhmet/issue` issue as its
cause, and is named after the issue's code, as #164 decided for every sekhmet
package (step 4):

| Panic                              | Raised by                                     | Issue value             |
| ---------------------------------- | --------------------------------------------- | ----------------------- |
| `Panic (effect/InvalidStepBudget)` | `new Scheduler`, `new Runtime`, `ctx.fork`    | `{ owner, stepBudget }` |
| `Panic (effect/NotAContinuation)`  | a fiber, as its `Panicked` payload            | `{ returned }`          |
| `Panic (effect/TasksThrew)`        | the scheduler, for two or more throwing tasks | `{ thrown }`            |
| `Panic (enum/UnexpectedVariant)`   | every failed `expect…` and `unwrap…`          | enum's facts            |

- **The issue's message is fixed; the panic's names what was found.** The
  issue says the rule ("A step budget must be a positive integer or
  Infinity."), and the panic's message keeps its text, with the owner and
  budget, or what the step returned. The several-tasks panic gives only the
  count, so building it never reads a thrown value.
- **Values are described by panic's `describeThrown`** (owner, 2026-12-04):
  the budget, and what a step returned, which keeps #215's two hints (a
  `Promise`: use `Async`; a struct that isn't a continuation: wrap a `Result`
  in `Ready`). Anything else now reads as `describeThrown` gives it: a number
  as itself (`got 42`, where it was `got a number`), a plain object as
  `[object Object]`, an error as its name and message, and a value that can't
  be read as `an unreadable object`.
- **Building a message never throws.** `describeThrown` never throws, and the
  hints' reads are guarded, so a Proxy whose traps throw still gives the
  panic. The continuation check had the same hole: a step that returned such a
  Proxy threw out of the turn and left its fiber `Running`; it now ends
  `Panicked`.
- **`NotAContinuation` is built, not thrown.** It is the payload of the fiber's
  `Panicked`, so it is made with issue's `toPanic`, which returns the panic
  `raiseToPanic` would throw: the code as its name, the issue as its cause.
- **Several throws become one panic, one stays as it was.** This replaces
  decision 13's `AggregateError`, as vow's `resolve` replaces its own with
  `vow/DependentsThrew`: owner, 2026-12-03, "aggregates become Panics with an
  issue cause". Its code follows the aggregate pattern
  `<Things><Verb>ed` (owner, 2026-12-04), as `vow/DependentsThrew` and
  `lifetime/CleanupsFailed` do; it was briefly `effect/SeveralTasksThrew`
  before release. A single throw still leaves unchanged, so a boundary still
  recognizes a payload it has already reported.
- **Unwraps raise enum's issue.** The enums' `expect…` and `unwrap…` call
  enum's `assertIsolated` with their message, so a failed unwrap is
  `Panic (enum/UnexpectedVariant)`, whose issue holds the expected kind, the
  value and its payload, as every enum's in sekhmet. There are no per-package
  unwrap codes.
- **No guards, and the fact records stay internal.** Effect exports no guard
  for these panics; read the cause with `readIssue` and check its code. The
  values' records are named `<Code>Info` (`InvalidStepBudgetInfo`,
  `NotAContinuationInfo`, `TasksThrewInfo`) but not exported, since no guard
  narrows to them and no doc reads them (owner, 2026-12-04).

