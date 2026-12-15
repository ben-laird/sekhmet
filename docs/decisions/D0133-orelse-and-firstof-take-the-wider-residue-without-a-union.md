---
id: D133
title: '`orElse` and `firstOf` take the wider residue, without a union'
status: accepted
date: 2026-11-20
decision-makers: []
scope: issue
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["issue#20"]
---

# D133: `orElse` and `firstOf` take the wider residue, without a union

_Moved by [26](D0139-recovery-moves-to-sekhmet-breaker-owner-2026-12-03.md) (2026-12-03, #164): it now governs `@sekhmet/breaker/recovery`; what it says of attempts and issues is superseded by [25](D0138-an-issue-has-no-state-owner-2026-12-02.md)._

2026-11-21, the owner's call. A recovery is covariant in its residue, so the
composite's residue is the wider of its parts', never `R | S`: a union of
residues couldn't be untangled again. Mini `orElse` and `firstOf` already
inferred it (`orElse(fail("x"), useDefault)` is a `Config` recovery, and
`number` with `Config` is a type error), but the main `orElse` method fixed
`R` from its class, so `fail("x").orElse(useDefault)` needed the `fail`
annotated. Mini `orElse` now takes `self: Recovery<T, R, unknown>`, since
`self`'s error is dropped anyway, and gen-main emits that receiver as a
`this` parameter (as for enum's receiver-constrained methods, #76):
`orElse<T, R, F>(this: Recovery<T, R, unknown>, next: mini.Recovery<T, R,
F>): Recovery<T, R, F>`. Both orders now infer, with no annotation.
`firstOf` needed no change: its tuple already infers the widest residue,
and rejects unrelated ones. (`orElse` here is today's `or`; see 21.)

