---
id: D123
title: '`fromPromise` mirrors vow''s contract'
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
aliases: ["issue#10"]
---

# D123: `fromPromise` mirrors vow's contract

_Moved by [26](D0139-recovery-moves-to-sekhmet-breaker-owner-2026-12-03.md) (2026-12-03, #164): it now governs `@sekhmet/breaker/recovery`; what it says of attempts and issues is superseded by [25](D0138-an-issue-has-no-state-owner-2026-12-02.md)._

`fromPromise({ repair, panics })` takes a `(value: T) => Promise<R>` and
gives `Recovery<T, R, unknown>`: fulfillment is `Ok(residue)`, and a rejection
is `Err(reason)` typed `unknown`, as `@sekhmet/vow`'s `fromPromise` does (it
is built on it). The rejection is always handled, and a dependent that
throws is reported to the panic runtime's hook. A synchronous throw from
`repair` is a bug and propagates.

_Refined by [18](D0131-a-panic-in-an-async-repair-goes-to-the-panic-hook-and.md):
a `Panic` rejection is reported, and settles as `Panicked`, not as an `Err`._

_Ported 2026-11-29: vow's `fromPromise` is retired (#114), so the recovery
is no longer built on it; the contract above is unchanged (see
[Ported to main's protocols](../design/issue.md#ported-to-mains-protocols-2026-11-29))._

