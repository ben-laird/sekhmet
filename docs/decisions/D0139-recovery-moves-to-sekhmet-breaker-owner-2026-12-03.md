---
id: D139
title: '`Recovery` moves to `@sekhmet/breaker` (owner, 2026-12-03)'
status: accepted
date: 2026-12-03
decision-makers: []
scope: issue
issues: []
changes: []
resolves: []
supersedes: [D117]
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["issue#26"]
---

# D139: `Recovery` moves to `@sekhmet/breaker` (owner, 2026-12-03)

The `recovery` feature moves, unchanged, to `@sekhmet/breaker/recovery` and
`…/recovery/mini`: breaker is its only package user, and `Recovery`
overlaps `@sekhmet/effect`'s `Effect`, which will cover it after
[#249](https://github.com/ben-laird/sekhmet/issues/249). Breaker's
[decision 20](D0086-breaker-hosts-recovery-until-effect-covers-it-owner-decided.md)
has the reasons. Ruled out: a new `@sekhmet/recovery` package (a name we
would likely retire), and leaving it here until #249 (issue would keep
depending on enum and vow).

