---
id: D126
title: '`render` stops at a handled issue and at a repeat'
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
aliases: ["issue#13"]
---

# D126: `render` stops at a handled issue and at a repeat

_Superseded by [25](D0138-an-issue-has-no-state-owner-2026-12-02.md) (2026-12-02, #164)._

A handled issue no longer holds its value, so `render` can't follow its
cause, and the chain stops there. The chain also stops at an issue already
printed, so a cycle prints each issue once. Handled issues are marked
`(handled)` after their code.

