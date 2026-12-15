---
id: D121
title: 'Three main/mini features, no root export'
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
aliases: ["issue#8"]
---

# D121: Three main/mini features, no root export

_Superseded by [25](D0138-an-issue-has-no-state-owner-2026-12-02.md) (2026-12-02, #164)._

`issue`, `recovery` and `attempt` each have a generated main (method
chaining) and a mini barrel. There is no root `.` export, because names like
`map` clash across features, as in `@sekhmet/enum`.

_Extended by [17](D0130-issue-predicates-are-booleans-narrow-the-state-snapshot.md):
`IssueState` is now a fourth feature, `state`._

