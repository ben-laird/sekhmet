---
id: D115
title: Issue is invariant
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
aliases: ["issue#2"]
---

# D115: Issue is invariant

_Superseded by [25](D0138-an-issue-has-no-state-owner-2026-12-02.md) (2026-12-02, #164)._

`Issue<in out T, in out R>` is invariant because it changes in place: a
widened view could otherwise write the wrong residue
([#98](https://github.com/ben-laird/sekhmet/issues/98)). A `@ts-expect-error`
test keeps it so.

_Limited by [19](D0132-the-main-classes-leave-a-method-bivariance-gap.md): a
structural view of the main class can still widen `R`._

