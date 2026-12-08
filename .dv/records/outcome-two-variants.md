---
type: feat!
packages:
  - "@sekhmet/panic"
---

Outcome has two variants: Outcome<T, P = unknown> = Ok(T) | Panicked(P), Rust's thread::Result. Ok means the work returned without panicking; fallible work under a boundary is Outcome<Result<T, E>, P>, an expected failure being Ok(Err(error)). catchUnwind returns Vow<Outcome<T>> (was Vow<Outcome<T, never, unknown>>), and the boundary's Outcome<Result<T, E>> needs no conversion. New: andThenOk on an Outcome<Result<T, E>, P> runs a fallible step on the inner Ok value and passes an Err or a Panicked through; intoInner(this: Outcome<T, never>): T replaces intoResult. Changed: recover(handler: (payload: P) => T) returns T; panicResult takes any Outcome<T, P> and returns Result<T, P> (intoNested merged into it); flattenEither turns an Outcome<Outcome<T, P>, Q> into an Outcome<T, Either<P, Q>>. Removed outright: Err, isErr, isErrAnd, err, ok, mapErr, inspectErr, mapOr, mapOrElse, expect, expectErr, unwrapErr, unwrapOr, unwrapOrElse, or, orElse, fromResult (Ok(result) is the conversion), fromCaught (the identity now), intoNested, intoResult, flattenResult, and the panic/RuledOutErr issue. Reach the Result through map or unwrap: o.map((r) => r.mapErr(f)), o.unwrap().unwrapErr(), o.unwrap().unwrapOr(fallback). (#311)
