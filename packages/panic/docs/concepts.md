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
`console.error(payload)` prints it. A value whose getters or
Proxy traps throw is wrapped all the same.

`asPanic({ thrown, name })` does the same wrapping by hand, under a name of
your own: throw its result inside a boundary to say what failed, as
`@sekhmet/lifetime` does with `Panic (CleanupFailed)`.

A `Panic` here means what `instanceof Panic` says it is: one built by the class
this package re-exports from `@sekhmet/primordials/panic`, by the same class in
a second copy of primordials, or by a subclass of either. A `Panic` from
another realm, a Proxy of one and a look-alike are foreign, and are wrapped. So
is an `AggregateError`, whatever is inside it.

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

`P` is the payload, `unknown` by default. A boundary's payload is always a
`Panic`, but an `Outcome` you build yourself can hold anything. Prior art: Effect's `Exit` (`Fail` versus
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

Main's `and`, `andThen`, `or`, `orElse` and `recover` keep the types the
receiver has: the error and the payload in `and` and `andThen`, the value and
the payload in `or` and `orElse`, and the value in `recover`. A step supplies
one only where the receiver has none, which its type says with `never`. So
`Ok(1).andThen(() => Err("bad"))` is an `Outcome<never, string, never>`, and
each type is decided alone: a receiver with a payload type and no error takes
the step's error and keeps its own payload.

A step that doesn't fit is an error at the call, never a union of the two that
fails later, where the value is used. A fallback of `Ok(new Map())` keeps a
`Map<string, number>`, and a misspelled literal or a `null` is rejected. To
widen, name the receiver's type, after the method's own parameter
(`found.andThen<string, NotFound | Denied>(…)`), or annotate the receiver. A
boundary's payload is `unknown`, which holds any other, so a step chained onto a
boundary's `Outcome` may panic with anything.

A predicate leaves open what the variant can't hold: where `isOk` holds there is
no error or payload, and where `isErr` or `isPanicked` holds, no value. Mini
infers from the receiver and the step together instead, so it joins what
TypeScript can join.

One wrong step compiles, a known bug
([#285](https://github.com/ben-laird/sekhmet/issues/285)): in code generic over an
`Outcome`'s types, after a step that fits, on a value that another step returned,
a step of another type parameter is accepted too. It may be on that value, or
on another of its type later in the same function or class.

```ts ignore
const bad = <T, U, E, P>(
	outcome: Outcome<T, E, P>,
	next: () => Outcome<T, E, P>,
	other: () => Outcome<U, E, P>,
) => {
	const kept = outcome.orElse((error) => Err(error));
	const first = kept.orElse(next);
	const second = kept.orElse(other); // accepted: typed as a T, and holds a U
	return { first, second };
};
```

In such code, annotate `kept`, `second` or what the function returns with the types
you mean: each makes the second step an error.

Some calls cost more than they did when these types were the class's alone:

- **A union of receivers** is read as one `Outcome`. Where TypeScript infers no
  one type for a type its arms share with the step
  (`Outcome<number, NotFound> | Outcome<number, Denied>` and `andThen`; not
  `"a"` and `"b"`, or a type and `null`), every step is an error, even one that
  throws, or that has no error of its own. Annotate the receiver with one type, or name it. Where one arm's
  type fits the other's, as a subclass with more fields does, the result has the
  wider of the two.
- **Generic code** over `T | null`, `E | NotFound` or `P | Crash`: after one step
  that has only one part of it and one that has only the other, a step that
  leaves it open (`Ok(1)`) is an error. Where the chain's result is annotated,
  one part is enough, if a step before it left the type open or had all of it.
  Annotate what the open step returns
  (`(): Outcome<number, never, never> => Ok(1)`). And after any step, `instanceof`,
  `typeof` and `Array.isArray` don't narrow the union to its type parameter, in a
  later callback either; `=== null` does. Annotate the step's result with the
  receiver's type.
- **`await`** of a generic value after a step isn't an `Awaited<T>`. Annotate the
  value as a `T` first.
- **A generic step passed by name** (`caught.andThen(parse)`) fills an open error
  or payload, or an open value, with `unknown`, or with the constraint of its
  own parameter. Call it in a callback (`(n) => parse(n)`), where it is `never`.
  In generic code its result doesn't fit the receiver's type either, so
  `(o: Outcome<T, E, P>): Outcome<T, E, P> => o.andThen(parse)` is an error (as
  are `orElse` and `recover`), and so are most steps chained onto it
  (`.andThen((t) => Ok(t))`, `.or(Ok(t))`). With the callback none is.
- **Part of an `Outcome`**: the methods need the whole receiver, so they can't be
  called on a `Pick` of it, or once pulled off it.
- **TypeScript 5.8 and older** reject a fresh literal, tuple or tagged object
  (`mode.or(Ok("off"))`). Name its type (`Ok<"on" | "off">("off")`).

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

When several dependents throw in one `resolve`, the vow throws a plain
`AggregateError` of them, and the boundary wraps and reports it as one foreign
throw, like any `AggregateError`: no error class is treated specially. A panic inside it that
was already reported is then reported a second time, inside the aggregate.
That is the one place report-once gives way. Keeping it would mean either
treating one error class specially or giving vows a routing option, and a
panic that several parts of the code hit at once may reasonably show up more
than once.

The record belongs to the runtime, so reporting is per runtime. A payload
that passes through a library's runtime and then yours is reported once by
each, through each runtime's own hook. One runtime can never silence another.

Two copies of this package in one program share their panics, so long as both
are 0.6.1 or later. A panic that passes boundaries of copies A, B and A again is
reported once by each copy's runtime. Only `isPanicHookFailure` is a copy's own:
it accepts a hook failure one of its own boundaries threw.

That holds for two copies of `Panic` itself too, when both come from
`@sekhmet/primordials` 0.1.2 or later. npm and Bun load two when an app installs
primordials directly, since they put the direct install and the one other
packages ask for in two folders. The two classes
[recognize each other's panics](https://ben-laird.github.io/sekhmet/primordials/concepts#one-panic-across-copies),
so a boundary keeps either's as is. A subclass, such as the panics
`@sekhmet/workflow` throws, is a `Panic` to both, but a check for the subclass
itself (`isTodoPanic`, say) still knows only its own copy.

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
recovering: it throws a new `Panic` named `Panic (PanicHook)`, whose cause is
`{ payload, thrown }`, the panic it was reporting (a foreign throw's wrapper
included) and what the hook threw, unchanged.

The runtime still records that panic as reported. An outer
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
