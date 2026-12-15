---
id: D12
title: A read of another realm's cell isn't detected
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
aliases: ["atum P2"]
---

# D12: A read of another realm's cell isn't detected

Owner-confirmed (2026-12-12). The design makes it a panic. With no
module-level state, a cell of realm B looks only at B's frame, which has no
reader, so a read of it inside a computation of realm A is silently
untracked. Detecting it needs module state (a shared "current reader"), a
read that passes the reader through (an explicit `get(reader)`, rejected in
the design's OQ-4), or an opt-in shared realm group, which isn't built. The
README documents the limitation under "Not yet".

