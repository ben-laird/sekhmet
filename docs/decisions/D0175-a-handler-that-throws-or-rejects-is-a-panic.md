---
id: D175
title: A handler that throws or rejects is a panic
status: accepted
date: 2026-11-21
decision-makers: []
scope: machine
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["machine#8"]
---

# D175: A handler that throws or rejects is a panic

_Confirmed by the owner in [decision 10](D0177-owner-answers-2026-11-21.md)._

Handlers run under a panic boundary passed to the machine (`panics`, the
`catchUnwind` pair of a panic runtime; one `catchUnwind` and panic's own
`PanicBoundary` since [decision 18](D0185-replayed-onto-main-s-protocols-2026-11-29.md)): a send settles `Panicked` with the
payload, the hook reports it, the machine stays where it was, and the queue
goes on. A send returns `Vow<Outcome<Result<Transition, Rejection>>>`, the
shape `@sekhmet/schema`'s `parse` returns (since
[#311](https://github.com/ben-laird/sekhmet/issues/311), 2026-12-08:
`Outcome` has two variants, and a rejection sits in the `Result` inside
`Ok`; it was `Vow<Outcome<Transition, Rejection, unknown>>`).

- **Alternative:** poison the machine after a panic (Rust's `Mutex`), so
  every later send is rejected.

