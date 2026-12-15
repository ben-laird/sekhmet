---
id: D94
title: '`Success` and `Failure` are generic in everything (#220)'
status: accepted
date: 2026-11-30
decision-makers: []
scope: effect
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["effect#6"]
---

# D94: `Success` and `Failure` are generic in everything (#220)

`Success<T = unknown, E = never, I = unknown>(value: T): Effect<I, T, E>` and
`Failure<T = never, E = unknown, I = unknown>(error: E): Effect<I, T, E>`, in
mini and main, so they infer or take annotations as `Ok` and `Err` do. They
were `Effect<void, …>`, and `Effect` is contravariant in its input, so neither
fit in a chain on a runtime with an input. The default is `unknown`, not
`void`, because a stored `Effect<unknown, …>` fits under any input. _Decided
by the owner, 2026-11-30 (#220)._

`Failure`'s first type parameter is now the value: an explicit
`Failure<MyError>(error)` becomes `Failure<never, MyError>(error)`, with no
alias (pre-1.0). The old spelling still compiles, but `MyError` is then the
value and the error is `unknown`.

