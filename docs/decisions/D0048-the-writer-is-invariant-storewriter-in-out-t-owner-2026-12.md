---
id: D48
title: 'The writer is invariant: `StoreWriter<in out T>` (owner, 2026-12-13)'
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
aliases: ["atum S3"]
---

# D48: The writer is invariant: `StoreWriter<in out T>` (owner, 2026-12-13)

Not contravariant like O10's `SignalWriter` (P15): a draft reads and
writes, so a writer narrowed by variance would let a widened writer write a
dog through a `Cat` draft. The variance is the type's honest one.

