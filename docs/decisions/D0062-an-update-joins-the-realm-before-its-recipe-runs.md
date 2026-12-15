---
id: D62
title: An update joins the realm before its recipe runs
status: accepted
date: 2026-12-13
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
aliases: ["atum S17"]
---

# D62: An update joins the realm before its recipe runs

`update` joins the open transaction before the recipe runs (P17's "realm
first"), so an update during a rollback panics with
`seshat/WriteDuringRollback` even if it would change nothing, and the
realm's rollback runs after the store's.

