---
id: D114
title: 'An issue is one occurrence, with a state that switches in place'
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
aliases: ["issue#1"]
---

# D114: An issue is one occurrence, with a state that switches in place

_Superseded by [25](D0138-an-issue-has-no-state-owner-2026-12-02.md) (2026-12-02, #164)._

`Issue<T, R>` has a permanent `code`, a `message`, an optional `hint` and
`docs` link (plain optional fields, not `Option`s), and a state:
`Unhandled(value: T)` or `Handled(residue: R)`. Handling switches the state in
place and never back. The value is the typed facts about the problem; the
residue is what handling yields.

