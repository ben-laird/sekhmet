---
id: D72
title: The guard stays synchronous when the recovery is
status: accepted
date: 2026-11-21
decision-makers: []
scope: breaker
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["breaker#6"]
---

# D72: The guard stays synchronous when the recovery is

Admission is a chain of `Vow`s on the machine's sends, so a synchronous
recovery's guarded call settles at once. Since
[decision 16](D0082-a-report-that-panics-releases-the-trial-owner-decided-2026.md)
(owner, 2026-11-29) the report's send is in the chain too: the guarded call
settles once its report has, which for a synchronous table is at once.

