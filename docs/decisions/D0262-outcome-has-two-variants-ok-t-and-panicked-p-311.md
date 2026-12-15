---
id: D262
title: '`Outcome` has two variants, `Ok(T)` and `Panicked(P)` (#311)'
status: accepted
date: 2026-12-08
decision-makers: []
scope: panic
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["panic#8"]
---

# D262: `Outcome` has two variants, `Ok(T)` and `Panicked(P)` (#311)

_Decided by the owner on 2026-12-08
([#311](https://github.com/ben-laird/sekhmet/issues/311)). Implemented the
same day._

`Outcome<T, E, P> = Ok(T) | Err(E) | Panicked(P)` becomes
`Outcome<T, P = unknown> = Ok(T) | Panicked(P)`, Rust's `thread::Result`.
Fallible work under a boundary is `Outcome<Result<T, E>, P>`: user code
returns a `Result`, and the boundary wraps whatever it returned in `Ok`.
`catchUnwind` returns `Vow<Outcome<T>>`, and every package that handed out
a three-variant outcome (schema's `parse`, machine's send, breaker's
`Recovery` and guard, lifetime's `Resource.start`) hands out the nested
shape.

This supersedes the shape #86 chose for `Outcome`. #86 rejected
`Result<Result<T, E>, Panic>` because the outer type was a `Result`, so its
combinators would read a panic as an expected failure. Here the outer type
is `Outcome`, whose combinators still pass `Panicked` through, so that
objection doesn't apply.

- **Why: the codebase already produced this shape.** Every live-`E` outcome
  was built from a boundary's `Outcome<Result<T, E>, never, P>` and
  flattened with `fromCaught`, at 13 call sites. The flattening, a dead
  `Err` arm in every match on a `catchUnwind`, and the `panic/RuledOutErr`
  issue existed only to support the third variant.
- **`Ok` keeps its name.** It means "returned without panicking", so
  `Ok(Err(error))` reads as "returned an error". The README and concepts
  guide say so.
- **One bind helper, `andThenOk`,** on `Outcome<Result<T, E>, P>`: it runs
  a fallible boundary-crossing step on the inner `Ok` value and passes an
  `Err` or a `Panicked` through. Everything else reaches through `map` and
  a `Result` function (`o.map((r) => r.mapErr(f))`, `o.unwrap().unwrapErr()`).
- **`intoInner(this: Outcome<T, never>): T`** replaces `intoResult`: the
  type proves it can't throw.
- **`recover(handler: (payload: P) => T): T`** (owner-confirmed
  2026-12-08): it returns the `T` itself, not an `Outcome`. A fallible `T`
  is a `Result`, so the handler returns one itself; no `Either` is needed.
- **`panicResult`** is unconstrained, `Outcome<T, P>` to `Result<T, P>`;
  `intoNested` merges into it. It is the explicit bridge to a
  `Result<Result<T, E>, P>`, and rebuilds #86's hazard on request.
- **`flattenEither`** shrinks to `Outcome<Outcome<T, P>, Q>` to
  `Outcome<T, Either<P, Q>>`.
- **Removed:** `Err`, `isErr`, `isErrAnd`, `err`, `mapErr`, `inspectErr`,
  `expectErr`, `unwrapErr`, `or`, `orElse` (with no `Err`, "or" is
  `recover`), `fromResult` (`Ok(result)` is the conversion), `fromCaught`
  (the identity now), `intoNested`, `intoResult`, `flattenResult` (a
  question about `Result`, with no users) and the `panic/RuledOutErr`
  issue. The fallbacks `unwrapOr`, `unwrapOrElse`, `mapOr`, `mapOrElse`,
  `expect` and `ok` went too (owner-confirmed 2026-12-08). Each resumed a
  panic first, so its fallback, its `Err` handler or its message only ever
  applied to an `Err`; with no `Err` left, `unwrapOr(o, x)` is `unwrap(o)`,
  `mapOr` and `mapOrElse` are `unwrap(map(o, f))`, `ok(o)` is always
  `Some(unwrap(o))`, and `expect`'s message never showed for a panic. A
  fallback for an expected error goes on the inner `Result`:
  `o.unwrap().unwrapOr(x)`.
- **The remaining hazard is the inverse mistake:** generic code over
  `Outcome<T, P>` sees `Ok(Err(e))` as a success. It is never silent at a
  typed API, since anything that cares about `E` names
  `Outcome<Result<T, E>, P>`.

