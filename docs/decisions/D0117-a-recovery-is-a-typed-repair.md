---
id: D117
title: A recovery is a typed repair
status: superseded
date: 2026-11-20
decision-makers: []
scope: issue
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: [D139]
amends: []
amended_by: []
tags: []
aliases: ["issue#4"]
---

# D117: A recovery is a typed repair

_Superseded by [26](D0139-recovery-moves-to-sekhmet-breaker-owner-2026-12-03.md) (2026-12-03, #164)._

`Recovery<T, R, E>` is a `Struct` wrapping `(value: T) => Vow<Result<R, E>>`,
built with `new Recovery(fn)`. It can be sync or async; a sync one returns an
already-resolved vow. Its type decides which issues it fits, so it never
needs to decline at runtime. There is no `recovery()` helper: the owner
removed it on purpose.

_Refined by 18: the vow now carries an `Outcome<R, E, unknown>` (since #311,
an `Outcome<Result<R, E>>`; [panic decision 8](D0262-outcome-has-two-variants-ok-t-and-panicked-p-311.md))._

