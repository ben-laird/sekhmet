---
id: D124
title: '`retry`''s `times` counts retries'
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
aliases: ["issue#11"]
---

# D124: `retry`'s `times` counts retries

_Moved by [26](D0139-recovery-moves-to-sekhmet-breaker-owner-2026-12-03.md) (2026-12-03, #164): it now governs `@sekhmet/breaker/recovery`; what it says of attempts and issues is superseded by [25](D0138-an-issue-has-no-state-owner-2026-12-02.md)._

`retry(self, { times })` runs `self` at most `times + 1` times: `times` is
how many more runs follow a failure, so `times: 0` is `self`. It keeps the
last error. A `times` that isn't a non-negative integer panics
(`InvalidRetryTimes`; `breaker/InvalidRetryTimes` since breaker's decision
21) when the recovery is built.

