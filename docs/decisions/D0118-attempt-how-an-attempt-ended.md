---
id: D118
title: 'Attempt: how an attempt ended'
status: superseded
date: 2026-11-20
decision-makers: []
scope: issue
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: [D138]
amends: []
amended_by: []
tags: []
aliases: ["issue#5"]
---

# D118: Attempt: how an attempt ended

_Superseded by [25](D0138-an-issue-has-no-state-owner-2026-12-02.md) (2026-12-02, #164)._

`Attempt<out R, out E>` is `AlreadyHandled(residue) | Handled(residue) |
Failed(error)`. `issue.attempt(recovery)` returns `Vow<Attempt<R, E>>`. When
the recovery settles, the state is read again: if the issue is already
handled, the result is `AlreadyHandled(thatResidue)` whatever this attempt's
own result was; otherwise `Ok` switches the issue and gives `Handled`, and
`Err` gives `Failed`. Between concurrent attempts, the first to finish wins.

_Refined by 18: a fourth variant, `Panicked(payload)`._

