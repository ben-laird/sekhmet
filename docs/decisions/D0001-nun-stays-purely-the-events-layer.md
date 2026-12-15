---
id: D1
title: nun stays purely the events layer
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
aliases: ["atum O1"]
---

# D1: nun stays purely the events layer

No pull or cell kind in nun, and no public current-value node. Values,
versions and the pull phase live in atum; nun carries only `void` change
marks, and an edge exists exactly when a nun subscription does (subscribe
adds an edge, `close()` removes it). This settled the design's OQ-3.

