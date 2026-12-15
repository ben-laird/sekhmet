---
id: D5
title: 'Effects flush synchronously, unless deferred'
status: accepted
date: 2026-12-12
decision-makers: []
scope: atum
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["atum O5"]
---

# D5: Effects flush synchronously, unless deferred

They flush when the outermost write or `batch` returns;
`realm({ panics, scheduleFlush? })` can defer them. Since P17, "outermost"
means a write outside any transaction, or the commit of the outermost
seshat transaction.

