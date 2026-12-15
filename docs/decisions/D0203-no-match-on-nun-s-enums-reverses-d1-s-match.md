---
id: D203
title: No `.match()` on nun's enums (reverses D1's `match`)
status: accepted
date: 2026-12-08
decision-makers: []
scope: nun
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["nun R4"]
---

# D203: No `.match()` on nun's enums (reverses D1's `match`)

Main enums extend their mini classes by design, and are matched with the
free `match` from `@sekhmet/enum/core/mini`, as main `Result` and `Outcome`
are. The hand-written `.match()` on main `Signal`, `Ending` and
`SubscriptionStatus` is gone, and so are the mini `match` modules
(`…/mini/match`) it was generated from, which only retyped enum's `match`.
The D1 bullet that gave them `.match()` came from the coordinator, not the
owner. Main tests reach the free `match` through a namespace import
(`import * as core from "@sekhmet/enum/core/mini"`), as test-forms allows.

