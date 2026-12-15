---
id: D134
title: '`or` takes a recovery, `orElse` builds one from the error'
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
aliases: ["issue#21"]
---

# D134: `or` takes a recovery, `orElse` builds one from the error

_Moved by [26](D0139-recovery-moves-to-sekhmet-breaker-owner-2026-12-03.md) (2026-12-03, #164): it now governs `@sekhmet/breaker/recovery`; what it says of attempts and issues is superseded by [25](D0138-an-issue-has-no-state-owner-2026-12-02.md)._

2026-11-21, the owner's call. Recovery follows Rust's and `@sekhmet/enum`'s
`or`/`orElse` convention: `or` takes the next value itself, and `orElse`
produces it lazily from what failed. So the eager combinator of 6 and 20 is
renamed `or(self, next: Recovery<T, R, F>)`, with its typing unchanged
(pre-1.0, no alias), and a new `orElse(self, next: (error: E) =>
Recovery<T, R, F>)` builds the next recovery from `self`'s error, as
`Result.orElse` does. It passes the error only, not the value: the built
recovery already receives the value when it runs, and choosing by value is
`when`'s job.

`orElse` widens the residue the same way, with no union, in mini and main.
Its receiver passes distinct type parameters (`Recovery<T, R, E>`, since
`E` feeds the callback), which gen-main would make the class's, fixing `R`.
So gen-main gained a per-feature `constrained` list that forces the
`this`-parameter form, and recovery lists `orElse`:
`orElse<T, R, E, F>(this: Recovery<T, R, E>, next: (error: E) =>
mini.Recovery<T, R, F>): Recovery<T, R, F>`. `firstOf` stays an eager list.

