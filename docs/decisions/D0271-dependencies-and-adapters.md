---
id: D271
title: Dependencies and adapters
status: accepted
date: 2026-12-14
decision-makers: []
scope: seshat
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["seshat#5"]
---

# D271: Dependencies and adapters

_Decided by the owner on 2026-12-12 (#345, OQ-3). Phase 6, the atum client,
implemented 2026-12-13 in atum; phases 4, 5, 7 and 8 not built._

seshat depends only on `@sekhmet/primordials`, `@sekhmet/enum`,
`@sekhmet/issue` and `@sekhmet/panic` (and `@sekhmet/vow` later, for sagas).
Adapters for packages below it (the enum slots, phase 4) live in seshat;
packages above it host their own (atum's realm, nun's `held` sender,
machine's engine hook), so seshat never imports an unpublished prototype.
An atum realm with no context makes a private one (OQ-10). The order: slot
adapters, nun `held`, the atum client, machine, then sagas in their own
issue.

The atum client came first, in atum's `src/transaction.ts` (atum decisions
P17 to P23). The two gaps it found in seshat's API are filled by
[decision 14](D0280-settle-hooks-and-isrollingback.md).

