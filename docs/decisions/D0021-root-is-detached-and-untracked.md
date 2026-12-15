---
id: D21
title: '`root` is detached and untracked'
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
aliases: ["atum P11"]
---

# D21: `root` is detached and untracked

Confirmed by the owner (2026-12-14, #373).

It owns no parent (Solid's `createRoot`) and clears the reader. A write in
it is still a panic if it runs inside a memo's compute.

