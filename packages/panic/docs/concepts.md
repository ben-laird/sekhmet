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

The class and those two functions live in `@sekhmet/primordials/panic`, and
this package re-exports them: import them from here. It is Rust's layering.
`panic!` is in `core`, and `catch_unwind` and the hook are in `std::panic`, so
primordials can panic, and this package handles panics. A package below this
one, which can't import it, panics with the same class.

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

A boundary catches every throw, not only `Panic`s: a throw from code you
don't own still has to be reported and recovered from. What it hands back is
always a `Panic`, though its type stays `unknown`, as Rust's payload is
`Box<dyn Any>`.

## A foreign throw is wrapped

JavaScript can throw anything, and code you don't own throws `Error`s and
strings. When a boundary catches a value that is no `Panic` (a throw, a
rejection, a thenable's failure), it wraps it in one, named
`Panic (Foreign)`, whose standard `Error.cause` is the thrown value. The
wrapper is what the hook gets, what `Panicked` holds, and what an unwrap or
`resumeUnwind` throws on. A `Panic` is never wrapped.

That makes "throw means panic" hold for every throw, and gives even a thrown
string an identity, so it is [reported once](#reported-once-per-runtime). The
cost is that code outside a boundary reads `.cause` to find the original:
`payload instanceof Panic && payload.cause instanceof SyntaxError`. An
expected failure of foreign code is better turned into a `Result` at the edge,
before a boundary sees it.

The wrapper reads like what it wraps. Its message names the value
(`TypeError: bad port`, or the string itself), and its stack holds the thrown
error's own frames, so a report points at the throw, not at the boundary. A
value with no stack of its own gets the boundary's. The default hook also
hands a panic's object cause that has no stack to the console, whether it was
thrown or given to the panic, and a wrapper's `cause` is an own property, so
`console.error(payload)` prints it. An issue cause (from any copy of
`@sekhmet/issue`) is the exception: the hook renders it with issue's `render`
right under the `panicked:` header and before the frames (what went wrong
before where), its code, message, hint, docs and chain of causes, rather
than dumping its struct. When the panic's message already starts with the
issue's (a panic raised with no message of its own, say), the issue's
`code: message` line is left out, so it isn't said twice. A value whose getters or
Proxy traps throw is wrapped all the same.

`asPanic({ thrown, name })` does the same wrapping by hand, under a name of
your own: throw its result inside a boundary to say what failed, as
`@sekhmet/lifetime` does with `Panic (CleanupFailed)`.

A `Panic` here means what `instanceof Panic` says it is: one built by the class
this package re-exports from `@sekhmet/primordials/panic`, by the same class in
a second copy of primordials, or by a subclass of either. A `Panic` from
another realm, a Proxy of one and a look-alike are foreign, and are wrapped. So
is an `AggregateError` of yours, whatever is inside it.

## Two kinds of failure, kept apart: `Outcome`

Work that runs inside a panic boundary can fail two ways: with an expected
error it returned (`E`), or with a bug it threw (`P`). Nesting them as
`Result<Result<T, E>, unknown>` lets an ordinary `mapErr` or `unwrapOr` on
the outer `Result` treat a bug as an expected failure. `Outcome<T, P>`
(`@sekhmet/panic/outcome`) is a separate enum with two variants, `Ok(T)` and
`Panicked(P)`, whose own rules keep a panic a panic. `Ok` means "returned
without panicking", as in Rust's `catch_unwind`, not "succeeded".

The rule: user code returns a `Result`, and a panic boundary returns an
`Outcome`. Holding an `Outcome` tells you a boundary was crossed. A runtime's
boundaries return `Outcome<T>`: they catch only throws. Work that can fail
returns a `Result`, so a boundary around it returns an
`Outcome<Result<T, E>>`, the shape of Rust's `JoinHandle::join` on a fallible
thread, and work that can't fail carries no dead error arm.

The outcome's combinators (`map`, `andThen`, `andThenOk`, …) pass a
`Panicked` through untouched, and `unwrap` resumes it: the payload is thrown
again. So no `Result` combinator can reach the panic. A fallback for an
expected error goes on the inner `Result` (`outcome.unwrap().unwrapOr(x)`),
after the panic is resumed, and never stands in for a bug. An error transform
reaches through (`outcome.map((r) => r.mapErr(f))`), and `andThenOk` chains a
second fallible step that crosses a boundary. Only the panic channel sees a
panic: `isPanicked`, `isPanickedAnd` (which narrows `P` with a type guard),
`mapPanicked`, `inspectPanicked`, `panicked`, `recover` (the Ok value, or what
a handler returns for the payload; the one fallback for a panic) and `resume`
(Rust's `resume_unwind`).

One hazard is left, the inverse of the nesting one: generic code over `Outcome<T>` reads
`Ok(Err(e))` as a return like any other. That is right for code that only
cares whether the work panicked; code that cares about the error names
`Outcome<Result<T, E>>`, and its type shows it.

`P` is the payload, `unknown` by default. A boundary's payload is always a
`Panic`, but an `Outcome` you build yourself can hold anything. Prior art:
Rust's `std::thread::Result` and `JoinHandle::join`.

`flatten` joins nested Outcomes that share their payload type, and
`flattenEither` keeps the two layers' payloads apart in an `Either`. The
bridges back to `Result`: `intoInner` needs an `Outcome` with no panic
channel (`P` is `never`) and returns its value without throwing, and
`panicResult` gives Rust's `thread::Result` shape, `Result<T, P>`, for
interop; keep it at the edge, since the outer `Result`'s combinators read a
panic as an expected error.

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

Each runtime holds a private record, a `WeakSet`, of the panics it has
reported or resumed. The hook runs at the runtime's innermost boundary that
catches an unwind; that boundary records the panic, and every other boundary
of the same runtime skips the hook for it. Nothing is written onto what was
thrown, so a frozen error is safe to throw. A foreign throw's panic is its
wrapper, made at the first boundary; the wrapper travels from there, so the
boundaries further out recognize it, and it is
[remembered](#one-failure-seen-raw-by-several-boundaries) should the raw value
turn up again.

`resumeUnwind` re-throws a caught payload without reporting it, and records
it too, so no boundary of the same runtime reports it afterwards. Given a raw
value, such as a wrapper's `cause`, it throws a wrapper of it, unreported.

A vow's dependents keep this whole in the common case. When one dependent
throws, a vow's `resolve` rethrows that value unchanged, through any chain of
derived vows, so a boundary that catches it recognizes a payload already
reported (a dependent that unwraps a `Panicked`). Wrap a resolve that may wake
a waiter in the boundary, `panics.catchUnwind(() => resolve(x))`, and a single
throwing waiter is reported once.

When several dependents throw in one `resolve`, the vow throws one
`Panic (vow/DependentsThrew)` whose issue holds them all, in order, and the
boundary reports that panic once, as itself. Report-once goes by identity and
never looks inside an issue's value, so a panic it holds that was already
reported is reported a second time, inside vow's panic.
That is the one place report-once gives way. Keeping it would mean either
treating one error class specially or giving vows a routing option, and a
panic that several parts of the code hit at once may reasonably show up more
than once.

The record belongs to the runtime, so reporting is per runtime. A payload
that passes through a library's runtime and then yours is reported once by
each, through each runtime's own hook. One runtime can never silence another.

Two copies of this package in one program share their panics, so long as both
are 0.6.1 or later. A panic that passes boundaries of copies A, B and A again is
reported once by each copy's runtime. `isPanicHookFailure` crosses copies too:
it recognizes a hook failure by its cause issue's code, which every copy
shares.

That holds for two copies of `Panic` itself too, when both come from
`@sekhmet/primordials` 0.1.2 or later. npm and Bun load two when an app installs
primordials directly, since they put the direct install and the one other
packages ask for in two folders. The two classes
[recognize each other's panics](https://ben-laird.github.io/sekhmet/primordials/concepts#one-panic-across-copies),
so a boundary keeps either's as is. A subclass is a `Panic` to both, but a
check for the subclass itself still knows only its own copy; a guard that
reads the cause issue's code, as `@sekhmet/workflow`'s `isTodoPanic` does,
knows them all.

An older copy doesn't take part. Primordials 0.1.1 has no mark to recognize, and
a panic package before 0.6.1 doesn't look for one, so across such a pair each
wraps the other's panics as foreign: every crossing makes a new panic, and that
A, B, A crossing is reported twice by A's runtime.

### Update your `@sekhmet` packages together

A lockfile can make two primordials out of one update. It keeps 0.1.0 for the
packages that asked for `^0.1.0`, and adds a newer copy for those that ask for
`^0.1.1`, as this package does from 0.6.0. Structs carry every enum and vow, and
0.1.0's can't be read by a newer copy, nor the other way. So with
`@sekhmet/enum` and `@sekhmet/vow` left on 0.1.0, the main `catchUnwind` fails
with `TypeError: Cannot read properties of undefined (reading 'variant')`, as
does any main method given such a value. Copies from 0.1.1 on read each other's
structs, so only 0.1.0 does this.

Update every `@sekhmet` package in one go, and check that your lockfile holds
no `@sekhmet/primordials` older than the rest ask for. A package left behind also panics with an older
panic package's `Panic`, which this one's boundaries wrap as a foreign throw.

This is the first difference from Rust. Rust calls its one global hook where
`panic!` runs. Here the hook runs at the boundary, not at the throw, since
only a boundary knows which runtime is catching.

## One failure, seen raw by several boundaries

A failure doesn't always travel as its wrapper. One rejected promise may be
awaited under five boundaries, four workers may each throw an aborted signal's
reason, and code may catch an error and throw it on. Each boundary then
catches the raw value. So a runtime remembers the wrapper it made of each
thrown object or function, in a `WeakMap`, and reuses it: those boundaries
settle with one panic, reported once. The record is the runtime's own, so
another runtime that catches the value raw makes a wrapper of its own. It keeps
neither the value nor the wrapper alive.

That makes two runtimes the first exception. A runtime doesn't know which value
another runtime's wrapper is of. If A catches an error raw, B catches A's
wrapper (an unwrapped `Panicked`) and B then catches the error raw too, B
reports two panics for the one failure. Pass one runtime down rather than mix
two.

A runtime can't tell that from two failures that throw one shared object, so
those are one panic as well, and the second is not reported. The panic
describes the first throw: its id, timestamp, message and stack are from then,
even if the object has changed since. Throw a new error for each failure.

A primitive has no identity to remember it by, so each raw throw of one is a
new panic, with its own report. And `asPanic` called by hand remembers
nothing, which is the second exception: a value you wrap before the boundary
sees it is wrapped anew each time, so what `@sekhmet/lifetime` names (one rejection behind two cleanups,
say) is one panic per cleanup.

## When the hook throws

A hook that throws is a panic while panicking. Rust aborts the process when
that happens. JavaScript has no portable abort, and killing the host would be
wrong in a browser or a server anyway, so the boundary instead stops
recovering: it throws a new `Panic` named `Panic (panic/HookFailure)`.
Its cause is an issue (from `@sekhmet/issue`) with the code
`panic/HookFailure`, whose value is `{ payload, thrown }`: the panic it
was reporting (a foreign throw's wrapper included) and what the hook threw,
unchanged. The panic's message names both, as in `The panic hook threw
Error: reporter offline while reporting Panic: bad state.`, so a report
shows them; the issue's message is the stable `The panic hook threw while
reporting a panic.`

The runtime still records that panic as reported. An outer
boundary then reports and catches the `Panic (panic/HookFailure)` like any other
unwind; with no outer boundary, the host reports it as an uncaught error.

Async work has no caller to throw to: the rejection was adopted in a promise
callback, and a `Vow` cannot reject. So the vow settles as `Panicked` with
the payload first, and its dependents see it; only then does the
`Panic (panic/HookFailure)` escape that callback, as an unhandled rejection, which the Deno and Node defaults treat as fatal: the
closest JavaScript comes to Rust's abort. A hook that throws while reporting
a throwing dependent of the vow escapes the same way. Only the first
`Panic (panic/HookFailure)` of an async double fault escapes: when the hook throws for
a rejection and again for a dependent, the later failure is dropped, though
its payload was still passed to the hook. Before the boundary was one
`catchUnwind`, its async form rejected its promise instead.

This is the second difference from Rust: a throwing hook doesn't abort, it
escalates to the next boundary out, or, on async work, settles the vow first
and then escapes. `isPanicHookFailure` recognizes the escalated panic by its
cause issue's code, so it accepts one from any copy of this package, and also
a `Panic` built by hand with that cause.
