---
kind: explanation
---

# Concepts

The ideas behind `@sekhmet/panic`, and why it is built the way it is. The
[recipes](./recipes.md) show how to put them to work, and the
[API reference](https://jsr.io/@sekhmet/panic/doc) maps each Rust
`std::panic` item to its counterpart here.

## A panic is not an error value

In Sekhmet, errors are values: a function that can fail in an expected way
returns a `Result`, and its caller has to deal with the failure because the
type says so. `throw` is kept for something else, a panic: something happened
that cannot happen unless the program is wrong. A broken invariant has no
sensible caller-side recovery, so it isn't part of the return type.

`Panic` gives that throw a structure: a message, an optional name to
categorize it, a typed cause, a unique id and a timestamp. Throw one with
`panic` (or `panicWithoutCause`); return a `Result` for anything a caller is
expected to handle.

## Reporting and recovery are separate

Rust's `std::panic` splits what happens to a panic in two. The panic hook
reports it: it writes the message, sends telemetry, records metadata. A
`catch_unwind` boundary recovers from it: it stops the unwind and hands the
caller a value. This package keeps the split. A runtime's hook reports, and
its boundaries (`catchUnwind`) recover, handing back a `Vow` of an
`Outcome`: `Ok` of the work's value or `Panicked` of what it threw. The vow
is there because the work may be sync or async; sync work settles it before
`catchUnwind` returns.

The hook never decides the outcome. It returns nothing, and what the program
does next is the caller's call, made on the `Outcome` the boundary returns:
turning a payload into an app error is a `recover` away. Keeping the two apart
means a reporter can be swapped without changing how the program recovers,
and recovery code never has to know where reports go.

A boundary catches every throw, not only `Panic`s, and hands back the thrown
value unchanged, typed `unknown`, as Rust's payload is `Box<dyn Any>`. A throw
from code you don't own still has to be reported and recovered from.

## Two kinds of failure, kept apart: `Outcome`

Work that runs inside a panic boundary can fail two ways: with an expected
error it returned (`E`), or with a bug it threw (`P`). Nesting them,
`Result<Result<T, E>, unknown>`, lets an ordinary `mapErr` or `unwrapOr` on
the outer `Result` treat a bug as an expected failure. `Outcome<T, E, P>`
(`@sekhmet/panic/outcome`) gives each its own variant: `Ok(T)`, `Err(E)` and
`Panicked(P)`.

The rule: user code returns a `Result`, and a panic boundary returns an
`Outcome`. Holding an `Outcome` tells you a boundary was crossed. A runtime's
boundaries return `Outcome<T, never, unknown>`: they catch only throws, so
their `Err` channel is `never`, and `panicResult` turns one into a
`Result<T, unknown>` where that is what other code expects.

The ordinary combinators (`map`, `mapErr`, `andThen`, `orElse`, …) pass a
`Panicked` through untouched. Where there is no `Outcome` to pass it through
in, as with `unwrapOr`, which returns a `T`, the panic is resumed: the payload
is thrown again, so a fallback for an expected error never stands in for a
bug. Only the panic channel sees a panic: `isPanicked`, `isPanickedAnd` (which
narrows `P` with a type guard), `mapPanicked`, `inspectPanicked`, `panicked`,
`recover` (a `Panicked` becomes the `Ok` or `Err` a handler returns, its
error kept apart from the outcome's own in an `Either`) and
`resume` (Rust's `resume_unwind`).

`P` is the raw payload, `unknown` by default, since JavaScript can throw
anything, not only a `Panic`. Prior art: Effect's `Exit` (`Fail` versus
`Die`), ZIO's `Exit`, and Rust's `JoinHandle::join`.

Flattening keeps sources apart too. `flattenResult` turns an
`Outcome<Result<T, E>, F, P>` into an `Outcome<T, Either<E, F>, P>`, so the
returned error and the outcome's own error stay distinct at runtime and in
the type, and `flattenEither` does the same for both channels of a nested
`Outcome`. `flatten` joins layers that share their types. The bridges back
to `Result` are typed by what they rule out: `intoResult` needs an `Outcome`
with no panic channel (`P` is `never`), `panicResult` one with no error
channel (`E` is `never`), and `intoNested` gives the nested form for interop.

## What a chain infers

A type that the receiver and the argument of a combinator both supply comes
from the two together: the error and the payload in `and` and `andThen`, the
value and the payload in `or` and `orElse`, and the value in `recover`,
`unwrapOr` and `unwrapOrElse`. So
`Ok(1).andThen(() => Err("bad"))` is an `Outcome<never, string, never>`, as in
Rust, where the parameter stays open until something decides it. Main infers
what mini does.

Two unrelated types are a mismatch, reported at the call, rather than a union
that fails later where the value is used. What TypeScript can join, it joins:
two literals of one primitive (so two string-literal errors become a union),
`null` or `undefined` with anything, and two classes where one structurally
fits the other, which become the wider one. A boundary's payload is `unknown`,
which holds any other, so a step chained onto a boundary's `Outcome` may panic
with anything.

Main also reads a narrowed `Outcome` right. Where `isOk` holds there is no
error or payload left, so the next step decides both; where `isErr` or
`isPanicked` holds there is no value left, so the fallback decides it. Mini's
free functions infer a narrowed `Outcome`'s error from its `Ok` value, so
annotate there.

A fallback's type is inferred too, so a bare one may widen the value, as in
mini: on an `Outcome<"on" | "off", E>`, `unwrapOrElse(() => "off")` is a
`string`; a computed object drops the value's optional fields, or fails to
match a tagged one; and `unwrapOr(new Map())` is a `Map<any, any>`. Name the
value where that matters, with an annotation (`const mode: "on" | "off" = …`)
or a type argument (`unwrapOrElse<"on" | "off">(…)`).

Two other costs come with it. A subclass that overrides one of these methods repeats
its signature, and one pulled off its receiver (`const { or } = outcome`) can
no longer be called.

## One runtime per program, and no global state

There is no global hook and no default runtime. Rust has one process-wide
hook; a JavaScript module-level hook would be shared by every library that
imports this package, and by every test in a run. Any of them could replace
it, and none could tell whose it was.

So a runtime is a value you create, with `definePanicRuntime()`, where your
program starts, and you run everything inside its boundaries. Runtimes are
independent: a hook set on one never sees a panic that only another runtime
catches. Tests can each create their own runtime without interfering, and a
library can keep its own runtime without touching yours.

## Main and mini runtimes

`definePanicRuntime` comes in two forms. The root's (`@sekhmet/panic`) is the
main one: its `catchUnwind` settles a main, method-chaining `Vow` of a main
`Outcome`, so you write `runtime.catchUnwind(main).poll().expectReady(…)`. The
one in `@sekhmet/panic/mini` settles mini values, for code that tree-shakes.
The main runtime wraps a mini one, so the hook, the report-once record and
`resumeUnwind` behave the same.

A main value subclasses the mini one, so a main runtime is a mini runtime too.
That is why an API that takes a boundary types it with the mini
`PanicBoundary`: you can pass it either runtime. The reverse doesn't hold, so
the main `PanicBoundary` takes only a main runtime.

## Reported once per runtime

A payload may pass through several boundaries on its way out: a nested
`catchUnwind`, an inner boundary that gives up and resumes the unwind, a
library's boundary inside yours. Reporting it at each would repeat the same
report.

Each runtime holds a private record, a `WeakSet`, of the object payloads it
has reported or resumed. The hook runs at the runtime's innermost boundary
that catches an unwind; that boundary records the payload, and every other
boundary of the same runtime skips the hook for it. The payload itself is
never touched: nothing is written onto it, so a frozen object or a `Panic`
from another library is safe to record.

`resumeUnwind` re-throws a caught payload without reporting it, and records
it too, so no boundary of the same runtime reports it afterwards.

A vow's dependents keep this whole in the common case. When one dependent
throws, a vow's `resolve` rethrows that value unchanged, through any chain of
derived vows, so a boundary that catches it recognizes a payload already
reported (a dependent that unwraps a `Panicked`). Wrap a resolve that may wake
a waiter in the boundary, `panics.catchUnwind(() => resolve(x))`, and a single
throwing waiter is reported once.

When several dependents throw in one `resolve`, the vow throws a plain
`AggregateError` of them, and the boundary reports it as one payload, like any
`AggregateError`: no error class is treated specially. A panic inside it that
was already reported is then reported a second time, inside the aggregate.
That is the one place report-once gives way. Keeping it would mean either
treating one error class specially or giving vows a routing option, and a
panic that several parts of the code hit at once may reasonably show up more
than once.

The record belongs to the runtime, so reporting is per runtime. A payload
that passes through a library's runtime and then yours is reported once by
each, through each runtime's own hook. One runtime can never silence another,
and two copies of this package simply act as two runtimes.

This is the first difference from Rust. Rust calls its one global hook where
`panic!` runs. Here the hook runs at the boundary, not at the throw, since
only a boundary knows which runtime is catching.

## Why primitives are reported every time

Primitives (strings, numbers, `undefined` and so on) can't go in a `WeakSet`.
Recording them in a `Set` instead would leak, and worse, would silence every
later throw of an equal value, which is a different unwind. So every boundary
that catches a primitive reports it, even after `resumeUnwind`: a duplicate
report is safer than a lost one. Throw a `Panic` (or another `Error`) to get
the once-only guarantee.

## When the hook throws

A hook that throws is a panic while panicking. Rust aborts the process when
that happens. JavaScript has no portable abort, and killing the host would be
wrong in a browser or a server anyway, so the boundary instead stops
recovering: it throws a new `Panic` named `Panic (PanicHook)`, whose cause is
`{ payload, thrown }`, the payload it was reporting and what the hook threw.

The runtime still records the original payload as reported. An outer
boundary then reports and catches the `Panic (PanicHook)` like any other
unwind; with no outer boundary, the host reports it as an uncaught error.

Async work has no caller to throw to: the rejection was adopted in a promise
callback, and a `Vow` cannot reject. So the vow settles as `Panicked` with
the payload first, and its dependents see it; only then does the
`Panic (PanicHook)` escape that callback, as an unhandled rejection, which the Deno and Node defaults treat as fatal: the
closest JavaScript comes to Rust's abort. A hook that throws while reporting
a throwing dependent of the vow escapes the same way. Only the first
`Panic (PanicHook)` of an async double fault escapes: when the hook throws for
a rejection and again for a dependent, the later failure is dropped, though
its payload was still passed to the hook. Before the boundary was one
`catchUnwind`, its async form rejected its promise instead.

This is the second difference from Rust: a throwing hook doesn't abort, it
escalates to the next boundary out, or, on async work, settles the vow first
and then escapes. `isPanicHookFailure` recognizes the
escalated panic, and accepts only one a boundary threw.
