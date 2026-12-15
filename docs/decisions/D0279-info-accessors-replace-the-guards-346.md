---
id: D279
title: 'Info accessors replace the guards (#346)'
status: accepted
date: 2026-12-14
decision-makers: []
scope: seshat
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["seshat#13"]
---

# D279: Info accessors replace the guards (#346)

_Decided by the owner on 2026-12-13 for every package
([#346](https://github.com/ben-laird/sekhmet/issues/346)). Implemented the
same day._

`isRollbackFailedPanic` and `isCommitHooksThrewPanic` are replaced by
`rollbackFailedInfo(thrown: unknown): Option<RollbackFailedInfo>` and
`commitHooksThrewInfo(thrown: unknown): Option<CommitHooksThrewInfo>`, with
the main `Option` from `@sekhmet/enum/option`, since the transaction feature
has no main/mini split. Each recognizes its panic exactly as its guard did
and returns `Some` of the issue's value, or `None`, and never throws. The
guards are removed, with no alias. The rule and its reasons are panic's
decision 9 (#346, `docs/decisions/panic.md`):
a guard narrowed to a mini `Issue`,
so a main caller had to write `Issue.fromMini(p.cause).value()` to reach the
info.

