---
id: D19
title: The validation pull runs inside the effect's boundary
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
aliases: ["atum P9"]
---

# D19: The validation pull runs inside the effect's boundary

Confirmed by the owner (2026-12-14, #373).

An effect's `Check` pull (refreshing its memos) runs under the boundary with
the body, so a memo that throws while being validated ends that effect,
never the flush or its siblings.

