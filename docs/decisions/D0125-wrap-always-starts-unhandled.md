---
id: D125
title: '`wrap` always starts unhandled'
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
aliases: ["issue#12"]
---

# D125: `wrap` always starts unhandled

_Superseded by [25](D0138-an-issue-has-no-state-owner-2026-12-02.md) (2026-12-02, #164)._

`wrap(self, wording)` returns a new, unhandled issue whose value is
`Wrapped<T, R>` (`{ readonly cause: Issue<T, R> }`), whatever the state of
its cause. Handling one never handles the other.

