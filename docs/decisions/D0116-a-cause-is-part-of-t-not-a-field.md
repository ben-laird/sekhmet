---
id: D116
title: 'A cause is part of `T`, not a field'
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
aliases: ["issue#3"]
---

# D116: A cause is part of `T`, not a field

An issue caused by another holds it in its value, as in
`Issue<{ readonly cause: Issue<Path> }>` (written with a residue type,
`Issue<{ cause: Issue<Path, Config> }, Config>`, before
[25](D0138-an-issue-has-no-state-owner-2026-12-02.md)). `wrap` builds that shape and `render` follows it.

