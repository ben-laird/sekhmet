---
id: D31
title: The write clock never turns back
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
aliases: ["atum P21"]
---

# D31: The write clock never turns back

Owner-confirmed (2026-12-13).

A rollback restores versions, caches and `validatedAt`, but not the
realm's write count (P4), so a detached memo always revalidates after a
rollback.

