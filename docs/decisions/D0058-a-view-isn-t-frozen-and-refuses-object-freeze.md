---
id: D58
title: 'A view isn''t frozen, and refuses `Object.freeze`'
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
aliases: ["atum S13"]
---

# D58: A view isn't frozen, and refuses `Object.freeze`

A view's target must stay extensible to report the node's keys (Proxy
invariants), so `Object.isFrozen(view)` is `false`, and `Object.freeze`,
`Object.preventExtensions` and `Object.setPrototypeOf` on a view panic
with `atum/ReaderWrite`, as every write does. Its properties report
`writable: false, configurable: true`; an array view's `length` reports
`writable: true, configurable: false`, as its shell has it.
`structuredClone` can't copy a Proxy: copy the snapshot.

