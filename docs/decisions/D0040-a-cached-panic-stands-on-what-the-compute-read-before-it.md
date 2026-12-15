---
id: D40
title: 'A cached panic stands on what the compute read before it threw (confirmed by the owner, 2026-12-13)'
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
aliases: ["atum P30"]
---

# D40: A cached panic stands on what the compute read before it threw (confirmed by the owner, 2026-12-13)

A compute that throws ends its run as one that returned (`endRun`): its
sources are exactly what it read before the throw, and the ones it no
longer read close, as a value's do. A deterministic compute's panic is a
function of those reads, so a change to any of them recomputes it, and a
change to a source it never reached can't. P8's union of old and new
sources (`abandonRun`) stays only for the throw that escapes the boundary,
which caches nothing. The cost: a compute that throws because of something
untracked recovers only when a tracked source changes, as a value would.

