---
id: D263
title: 'A panic is read through an info accessor that hands out a main `Option` (#346)'
status: accepted
date: 2026-12-13
decision-makers: []
scope: panic
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["panic#9"]
---

# D263: A panic is read through an info accessor that hands out a main `Option` (#346)

_Decided by the owner on 2026-12-13
([#346](https://github.com/ben-laird/sekhmet/issues/346)). Implemented the
same day._

Every exported panic guard (`is…Panic`, `isPanicHookFailure`) is replaced by
an info accessor, `<code>Info(thrown: unknown): Option<<Code>Info>`, named
after the issue's code with an `Info` suffix. It returns `Some` of the typed
info record, the issue's value, when `thrown` is that panic, and `None`
otherwise: for anything that isn't a `Panic`, a `Panic` whose cause isn't an
issue with that code, a value without the record's fields and types, and a
cause whose reads throw. It recognizes the panic exactly as the guard did
(`instanceof Panic`, then the cause read once with `readIssue` inside a
`try`/`catch`, its code compared and the value's fields checked), so it works
across copies and never throws. The guards are removed outright, with no
alias (pre-1.0).

| Removed guard          | Accessor                  | Package             |
| ---------------------- | ------------------------- | ------------------- |
| `isPanicHookFailure`   | `hookFailureInfo`         | `@sekhmet/panic`    |
| `isTodoPanic`          | `todoInfo`                | `@sekhmet/workflow` |
| `isUnimplementedPanic` | `unimplementedInfo`       | `@sekhmet/workflow` |
| `isUnreachablePanic`   | `unreachableInfo`         | `@sekhmet/workflow` |
| `isInvariantPanic`     | `invariantInfo`           | `@sekhmet/workflow` |
| `isSetupTeardownPanic` | `setupTeardownFailedInfo` | `@sekhmet/lifetime` |

- **Why:** a guard narrowed to a `Panic` of the **mini** `Issue`, since that
  is what `raiseToPanic` stores and another copy's issue has no methods, so
  a main caller had to write `Issue.fromMini(p.cause).value()` to reach the
  info it wanted. The info is what every caller read; the accessor hands it
  out directly, as data, and never hands out another copy's issue.
- **What it hands out:** a package with no main/mini split hands out the
  main `Option` (workflow, lifetime); a split package puts the accessor in
  mini, returning the mini `Option`, and main returns the main one
  ([the patterns skill](../../.claude/skills/patterns/reference.md), "What a package hands out").
  Panic's root is hand-written, so its main `hookFailureInfo` is
  `Option.fromMini(mini.hookFailureInfo(thrown))`.
- **Every guard had typed info,** so the fork the issue raised (an accessor
  returning `Option<Issue<unknown>>` for a panic with no typed info) did not
  arise.
- **The value check is a type predicate** on the info record
  (`isHookFailureInfo`, workflow's `matchesShape` over each record's
  `InfoShape`), private to its package, so the accessor needs no cast.
- **Breaking** for panic, workflow and lifetime (`feat!`).
