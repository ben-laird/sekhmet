---
id: D61
title: The commit cell ticks for every update that wrote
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
aliases: ["atum S16"]
---

# D61: The commit cell ticks for every update that wrote

The commit cell (S9) is written once per update whose recipe wrote
anything, even when every write was undone (x, then y, then x), since the
written nodes were copied and the snapshot is a new object. No field cell
is written then.

