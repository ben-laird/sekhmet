---
id: D119
title: '`orElse` drops the first error'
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
aliases: ["issue#6"]
---

# D119: `orElse` drops the first error

_Moved by [26](D0139-recovery-moves-to-sekhmet-breaker-owner-2026-12-03.md) (2026-12-03, #164): it now governs `@sekhmet/breaker/recovery`; what it says of attempts and issues is superseded by [25](D0138-an-issue-has-no-state-owner-2026-12-02.md)._

`orElse(self, next)` tries `next` when `self` fails, and drops `self`'s error,
like Rust's `Result::or_else`. `firstOf` behaves as `orElse` folded over
its list, and `retry` keeps the last error the same way. Both run their
recoveries in one loop of their own (decision 16) rather than nesting
`orElse`.

_Renamed by [21](D0134-or-takes-a-recovery-orelse-builds-one-from-the-error.md):
this combinator is now `or`, and `orElse` builds the next from the error._

_Refined by [20](D0133-orelse-and-firstof-take-the-wider-residue-without-a-union.md):
the composite takes the wider residue._

