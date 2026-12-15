---
id: D122
title: '`firstOf` takes a non-empty list'
status: accepted
date: 2026-11-20
decision-makers: []
scope: issue
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["issue#9"]
---

# D122: `firstOf` takes a non-empty list

_Moved by [26](D0139-recovery-moves-to-sekhmet-breaker-owner-2026-12-03.md) (2026-12-03, #164): it now governs `@sekhmet/breaker/recovery`; what it says of attempts and issues is superseded by [25](D0138-an-issue-has-no-state-owner-2026-12-02.md)._

`firstOf(recoveries)` takes `readonly [Recovery<T, R, E>, ...Recovery<T, R,
E>[]]`, so `firstOf([])` doesn't type-check: with nothing to try there is no
error to fail with. The alternatives were an `Option<E>` error (`None` for an
empty list) or a dedicated "nothing tried" error, both of which would burden
every non-empty call with a case it can't hit.

