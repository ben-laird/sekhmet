---
kind: reference
---

# Glossary

The terms of `@sekhmet/panic`'s ubiquitous language, each named the way the
code names it. The [concepts](./concepts.md) explain why each term behaves as
it does. Terms Sekhmet's packages share, such as [`Vow`](../../../docs/glossary.md#vow),
[`Result`](../../../docs/glossary.md#result), [`Option`](../../../docs/glossary.md#option),
[`Either`](../../../docs/glossary.md#either), [enum](../../../docs/glossary.md#enum) and
[variant](../../../docs/glossary.md#variant), [`Struct`](../../../docs/glossary.md#struct), and
[main and mini](../../../docs/glossary.md#main-and-mini), live in the
[root glossary](../../../docs/glossary.md) and aren't redefined here.

## Panics

- **Panic** (`Panic<T>`): a structured throw for something that cannot happen
  unless the program is wrong, such as a broken invariant. It is an `Error`
  with a message, an optional name, a typed cause, a unique id and a
  timestamp. Expected failures are `Result` values, never panics. The class,
  `panic` and `panicWithoutCause` are `@sekhmet/primordials/panic`'s,
  re-exported here.
- **Panic source** (`PanicSource<T>`, `PanicSourceBase`): what a `Panic` is
  built from: a message, an optional name and, for `PanicSource`, a cause.
- **`panic`** (`panic(source)`): throws a `Panic` built from a source. It
  returns `never`.
- **`panicWithoutCause`** (`panicWithoutCause(source)`): throws a `Panic`
  whose cause is `null`, for a broken invariant with nothing to attach.
- **Name**: a panic's category. A `Panic` with the name `Storage` is named
  `Panic (Storage)`; one with no name, or an empty one, is named `Panic`.
- **Cause** (`cause`): the typed data behind a panic, the same object the
  source gave. `check` narrows it.
- **Check** (`panic.check(guard)`): narrows a panic's cause with a type
  guard on it, so a cause that is a union reads without a cast.
- **Id** (`id`): a version 4 UUID unique to each `Panic`, even two built from
  one source. The metadata registry keys its entries by it.
- **Timestamp** (`timestamp`): the time the `Panic` was constructed.
- **Prelude** (`@sekhmet/panic/prelude`): `Panic`, `panic` and
  `panicWithoutCause` alone, without the runtime.

## The panic runtime

- **Panic runtime** (`PanicRuntime`, `definePanicRuntime()`): a value that
  pairs one panic hook with its boundaries and a report-once record. There
  is no default runtime and no global state; a program creates one where it
  starts, and runtimes never see each other's panics. The root's runtime is
  main, `@sekhmet/panic/mini`'s is mini.
- **Payload**: the `Panic` a boundary caught, typed `unknown`: the one that
  was thrown, or the wrapper of a foreign throw.
- **Foreign throw**: a throw, or a rejection, of anything that isn't `instanceof
  Panic`. A panic from another copy of `@sekhmet/primordials` is one, so it
  isn't foreign. The first boundary that catches a foreign throw wraps it.
- **`asPanic`** (`asPanic({ thrown, name })`): the panic a thrown value is:
  itself when it is a `Panic`, otherwise a wrapper of that name.
- **Describe a thrown value** (`describeThrown(thrown)`): any value as one
  piece of text, for a panic's message, never throwing: an error-like object
  as `name: message`, any other object as its tag, a primitive as its
  string. A Proxy, a revoked Proxy, a throwing getter or `toString`, or a
  Symbol where a string was typed still gives text. A wrapper's message and
  the hook failure's are built with it.
- **Wrapper** (`Panic (Foreign)`): the `Panic` a boundary makes of a foreign
  throw, whose `cause` is the thrown value and whose stack is that value's
  own. It is what is reported and what travels. A runtime reuses an object's
  wrapper wherever it catches that object raw; a primitive gets a new one.
- **Unwind**: a throw on its way out through the call stack, until a
  boundary stops it.
- **Boundary** (`catchUnwind(fn)`): where a runtime stops an unwind and
  recovers. It runs `fn`, sync or async, and hands back a `Vow` of an
  `Outcome`: `Ok` of what `fn` returned, or `Panicked` of the panic it threw
  or rejected with. Sync work settles the vow before `catchUnwind` returns; a
  returned thenable is adopted, as `await` adopts it.
- **Panic boundary** (`PanicBoundary`): the slice of a runtime that APIs
  taking user callbacks need, its `catchUnwind` and `resumeUnwind`. An API
  types it with the mini `PanicBoundary`, which a main runtime satisfies too.
- **Resume unwind** (`resumeUnwind(payload)`): throws a caught payload on to
  an outer boundary, unchanged and without reporting it again. A value that
  is no `Panic` is thrown wrapped.
- **Panic hook** (`PanicHook`): the function a runtime reports a panic to.
  It only reports; what the program does next is decided on the `Outcome`.
  It runs at the innermost boundary of its runtime that catches the unwind.
- **Hook info** (`PanicHookInfo`): what a hook is given: the payload, and its
  stack. A wrapper's stack is the thrown value's own, where it has one.
- **Default hook** (`defaultPanicHook`): a new runtime's hook, which writes a
  `panicked:` report to `console.error`: the payload's header, then an issue
  cause rendered with `@sekhmet/issue`'s `render` (less its heading when the
  panic's message already starts with the issue's), then the stack frames.
- **Set and take the hook** (`setHook`, `takeHook`): `setHook` installs a
  hook; `takeHook` returns the installed one and puts the default back, so
  hooks can be chained, the new one calling the one it took.
- **Reported once**: each runtime reports a panic once, however many of its
  boundaries it passes through, and never one it resumed. A foreign throw is
  reported once, as its wrapper.
- **Hook failure** (`HookFailureInfo`, `hookFailureInfo`): the
  `Panic (panic/HookFailure)` a boundary throws when its hook throws,
  whose cause is an issue coded `panic/HookFailure` holding the payload
  and what the hook threw. On async work it escapes after the vow settles.
  `hookFailureInfo` reads its info, `Some` for one recognized by that code
  from any copy, and `None` otherwise.
- **Issue cause**: Sekhmet's own panics carry an issue (`@sekhmet/issue`) as
  their cause, coded `panic/<Name>` for this package's: `panic/HookFailure`.
- **Metadata registry** (`PanicMetadataRegistry<M>`): a store of your own
  metadata about panics, keyed by each panic's id and built by a factory you
  give it.

## Outcome

- **Outcome** (`Outcome<T, P = unknown>`, `@sekhmet/panic/outcome`): what a
  panic boundary settles: `Ok(T)` or `Panicked(P)`. User code returns a
  `Result`; holding an `Outcome` says a boundary was crossed. A runtime's
  boundaries settle `Outcome<T>`, since they catch only throws.
- **Ok** (`Ok(value)`): the work returned without panicking, as in Rust's
  `catch_unwind`; not "succeeded". For fallible work the value is a
  `Result`.
- **Fallible outcome** (`Outcome<Result<T, E>, P>`): what a boundary settles
  around work that can fail: `Ok(Ok(value))`, `Ok(Err(error))` (an expected
  error the work returned) or `Panicked(payload)`. Rust's
  `JoinHandle::join` on a fallible thread has the same shape.
- **Panicked** (`Panicked(payload)`): the work threw; it holds the payload,
  a `Panic` when a boundary settled it.
- **Panic channel**: the `Panicked` side of an `Outcome`, seen only by
  `isPanicked`, `isPanickedAnd`, `mapPanicked`, `inspectPanicked`, `panicked`,
  `unwrapPanicked`, `expectPanicked`, `recover` and `resume`. The ordinary
  combinators (`map`, `andThen`, `andThenOk`, …) pass a `Panicked` through
  untouched.
- **Fallible bind** (`andThenOk(next)`): chains a step that returns an
  `Outcome<Result<U, E>, P>` onto the value of an `Outcome<Result<T, E>, P>`;
  a returned `Err` and a `Panicked` pass through.
- **Resume** (`resume`, `unwrap`, `iter`): throws the payload again,
  unchanged. A fallback for an expected error goes on the inner `Result`
  after it, so it never stands in for a bug.
- **Recover** (`recover(handler)`): the Ok value, or what the handler
  returns for a panic's payload; the one fallback for a panic.
- **Flattening** (`flatten`, `flattenEither`): joining nested Outcomes.
  `flatten` joins layers that share their payload type; `flattenEither`
  keeps each layer's payload apart in an `Either`.
- **Bridges to `Result`** (`intoInner`, `panicResult`): `intoInner` returns
  the value of an `Outcome<T, never>`, which can't throw; `panicResult` gives
  `Result<T, P>`, Rust's `thread::Result`, for interop.
