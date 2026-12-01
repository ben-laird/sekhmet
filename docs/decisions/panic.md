# Panic design

> The decision record for `@sekhmet/panic`, kept as project history. The user
> docs are the package's [README](../../packages/panic/README.md) and its
> [`docs/`](../../packages/panic/docs/) pages, and the API reference is on
> [JSR](https://jsr.io/@sekhmet/panic/doc).

This record starts with the wrapping of foreign throws
([#164](https://github.com/ben-laird/sekhmet/issues/164)); earlier choices
live in the package's docs and its changelog. The decisions are numbered in
the order they were made. Later ones refine or replace earlier ones; where
they do, the earlier text stays, marked _superseded_ with a link to its
successor.

## 1. Foreign throws are wrapped at the boundary (#164)

_Decided by the owner on 2026-11-29 (#164, decision 5), confirmed the same day
and again on 2026-11-30. Implemented 2026-11-30._

When `catchUnwind` catches a payload that isn't a `Panic` (a throw, a
rejection, or a thenable's failure), it reports a new `Panic` whose standard
`Error.cause` is the raw value, and `Panicked` carries that wrapper.

- **Why: report-once holds for every throw.** Reporting is once per runtime,
  by identity, so a thrown primitive was reported again at every boundary it
  crossed. The wrapper gives it an identity.
- **Why: "throw means panic" holds everywhere.** Expected failures from
  foreign code are converted at the edge, which is
  [#115](https://github.com/ben-laird/sekhmet/issues/115)'s job. It also makes
  #164's decision 6 (Sekhmet only ever throws `Panic`s) true of user code.
- **Cost:** a rethrow (`unwrap`, `resumeUnwind`) throws the wrapper, so code
  outside a boundary that checks `instanceof TheirError` reads `.cause`.

The rest was settled from the code while implementing it:

- **A `Panic` is one this copy's class built, subclasses included** _(since
  [decision 3](#3-the-panic-class-lives-in-primordials-164), the class is
  primordials', so a copy means a copy of primordials, not of this package)_. The check
  reads a private field, as `isPanicHookFailure` does, so it runs no Proxy
  trap. A Proxy of a `Panic`, a prototype look-alike, and a `Panic` from
  another realm or a second copy of the package are foreign. `instanceof`
  would let through a Proxy or a look-alike whose `id` and `cause` throw when
  read, and can throw itself. Wrapping a second copy's panic keeps the
  promise that a payload is this copy's `Panic`. The cost is report-once
  across copies: each crossing into the other copy makes a new wrapper, which
  no runtime has seen. A panic crossing boundaries of copies A, B, A is
  reported twice by A and once by B, and six alternating boundaries report
  three times each, with six wrappers nested. Before, each copy's runtime
  reported it once. The cure is one class, not unwrapping: the owner decided
  (2026-11-30) that moving `Panic` to `@sekhmet/primordials/panic` ships in
  the same release as this change (#164, "Shipping the move"), and
  [decision 3](#3-the-panic-class-lives-in-primordials-164) has the same
  measurements after it.
- **The same value thrown again is a new panic** _(superseded the same day by
  [decision 2](#2-a-runtime-remembers-each-thrown-objects-wrapper-164), for
  objects and functions; it still holds for primitives)_. No map from value to wrapper
  is kept. A primitive can't be a key, so remembering objects alone would
  make report-once depend on what was thrown, and a shared `Error` thrown
  twice is two failures: a duplicate report is safer than a lost one. This
  changes objects: an `Error` object caught raw by two boundaries (one
  rejected promise handed to both, say) was reported once and is now reported
  by each. A wrapper passed on is still reported once.
- **`resumeUnwind` of a raw value throws its wrapper**, recorded as resumed,
  so its runtime doesn't report it. A `Panic` is thrown unchanged.
- **The wrapper is named `Panic (Foreign)`.** Its message is the thrown
  value's name and message (or its text). Its stack is its own header over
  the thrown error's frames, or the boundary's stack when the value has none.
  Its `cause` is an own, non-enumerable property, as `new Error`'s is, so the
  console prints it; the default hook also hands any panic's object cause that
  has no stack to the console, typed causes included. Reading the value is guarded at every step, so a hostile one
  never makes the boundary throw, and a console that can't print it no longer
  makes the default hook throw.
- **A double fault's `PanicHookFailure.payload` is the wrapper**, since that is
  what the hook was reporting. What the hook threw, `thrown`, stays raw.
- **`Panicked`'s payload stays typed `unknown`**, and so does the hook's. It is
  always a `Panic` when a boundary settled it, but typing it so would change
  the `Outcome<_, _, unknown>` in every package's signatures (issue's
  `Attempt`, schema's `parse`, lifetime, machine, breaker), and an `Outcome`
  can be built by hand.
- **`asPanic({ thrown, name })` is the one way a foreign value becomes a
  `Panic`**, exported for code that names a throw of its own inside a boundary
  (lifetime's `CleanupFailed`), so no second, weaker describer is needed. A
  boundary calls it with the default name. It remembers nothing: lifetime's
  wrappers are made before the boundary sees the raw value, so a per-runtime
  memory of wrappers would not cover them unless it were shared.
- **An `AggregateError` is foreign**, including the one a vow's `resolve`
  throws for several dependents. No error class is special.
- **Main and mini runtimes behave the same**: main wraps a mini runtime.

## 2. A runtime remembers each thrown object's wrapper (#164)

_Decided by the owner on 2026-11-30, in review of decision 1._

A runtime keeps a `WeakMap` from each object or function one of its boundaries
catches raw (or `resumeUnwind` is given) to its wrapper, and reuses it.

- **Why:** one failure seen raw by several boundaries is reported once again,
  as it was before wrappers. Without it, a cached rejection awaited by five
  boundaries was reported five times, and so was one rejected promise given to
  two boundaries (twice), an aborted signal's reason thrown by four workers
  (four times) and a raw error rethrown after being caught (twice).
- **Primitives get a fresh wrapper each time**: they can't be keys, and equal
  ones are different throws.
- **Accepted cost:** one shared object thrown for two failures is reported
  once, as before wrappers. The wrapper is the first throw's: its id,
  timestamp, message and stack stay as they were, even if the object has
  changed since. One raw value keeps its first wrapper, and so its name.
- **Lifetime is an accepted exception.** It names a throw (`CleanupFailed`)
  with `asPanic` before the boundary sees the raw value, so the runtime never
  remembers it: one rejection behind two cleanups is two panics, where it was
  one report before wrappers.
- **The map is the runtime's**, with no module-level state, so two runtimes
  that each catch a value raw wrap it separately, and each reports it once.
- **Two runtimes are the second exception.** A runtime doesn't index another
  runtime's wrappers by their `cause`. If A catches a value raw, B catches A's
  wrapper and B then catches the value raw, B reports two panics. Reading the
  `cause` of every `Panic` would mistake a typed cause, or an `asPanic` under a
  name, for a wrapper of the boundary's.
- **The map is read again after wrapping.** Wrapping reads the value, whose
  getter may throw it into the same runtime. Without the second read the outer
  wrapper replaced the inner one, and the one object was reported twice.
- **It leaks nothing.** An entry's value reaches its key through `cause`, but a
  `WeakMap` entry is an ephemeron: the value is held only while the key is
  reachable some other way. Checked on 2026-11-30 with forced collections on
  V8 (Deno) and JavaScriptCore (Bun): with the runtime still alive, every
  value and wrapper that nothing else held was collected. It isn't in the
  suite, which can't force a collection on every runtime.

## 3. The `Panic` class lives in primordials (#164)

_Decided by the owner on 2026-11-30 (#164, "Layering"). Implemented
2026-11-30._

`Panic`, `panic` and `panicWithoutCause` live in `@sekhmet/primordials/panic`,
and `@sekhmet/panic` re-exports them, so nobody's imports change.

- **Why: Rust's layering.** `panic!` is in `core`; `catch_unwind` and the hook
  are in `std::panic`. Primordials can panic; the panic package handles
  panics. A package below this one, enum first, can then panic with the class
  every boundary recognizes.
- **What moved:** the class, `panic`, `panicWithoutCause`, their two source
  types, and the private UUID generator. The class draws its id and timestamp
  when constructed; the module does nothing when loaded, so it stays safe at a
  Worker's module scope.
- **What stayed:** everything that handles a panic. `asPanic`, the runtime and
  its hook, `PanicHookFailure` and `isPanicHookFailure` (its brand is a private
  subclass, per copy of this package), the registry and `Outcome`. `isPanic`
  stays private here: it reads the class's public `id` getter with the value
  as receiver, and the getter's private field does the check, so the class
  needed no new export.
- **Ruled out:** a dependency-free `@sekhmet/panic/core` entrypoint (enum would
  depend on panic and panic on enum, and `deno publish` refuses the circular
  package dependency), a new package for the catching half (most users'
  imports would change), and leaving enum's plain throws to the boundary
  (#164's decision 6 would fail outside one).
- **Two copies, measured again** (2026-11-30, the script that measured
  decision 1):

  | Loaded                                | A, B, A: reports by A, by B | Six alternating: A, B | Wrappers nested |
  | ------------------------------------- | --------------------------- | --------------------- | --------------- |
  | Before wrapping (0.5.0)               | 1, 1                        | 1, 1                  | none            |
  | Wrapping, class in the panic package  | 2, 1                        | 3, 3                  | 6               |
  | Class in primordials, one primordials | 1, 1                        | 1, 1                  | none            |
  | Class in primordials, two primordials | 2, 1                        | 3, 3                  | 6               |

  The single-copy row is the point: two versions of the panic package share
  their panics as long as they share a primordials. A panic package before
  0.6.0 has a class of its own, so its panics are wrapped (checked with the
  published 0.5.0).
- **It ships as a patch, primordials 0.1.1**, which the published `^0.1.0`
  accepts, so a fresh resolution loads one copy.
- **A lockfile can still hold two.** Deno keeps a locked `^0.1.0` at 0.1.0 and
  resolves a new `^0.1.1` to 0.1.1 beside it (checked with a hand-locked
  `@std/internal`). Then structs don't cross either: with enum and vow on
  0.1.0 and panic on 0.1.1, the main `catchUnwind` fails with `Cannot read
  properties of undefined (reading 'variant')`. So everything that depends on
  primordials is released with it: enum gets a patch and vow a minor, so panic
  0.6.0 asks for versions of them that ask for `^0.1.1`, and effect, job and
  workflow get minors. The minors are the owner's (2026-11-30): those packages'
  ranges start asking for an incompatible 0.x version, of enum (vow) or of panic
  (effect, job and workflow). An app that updates only some of its sekhmet
  packages under an old lockfile can still mix the two. From 0.1.1 on, copies
  of primordials share the struct key and read each other's structs
  ([primordials' decision 1](./primordials.md#1-copies-of-the-package-share-structs-key-164)),
  so only a mix with 0.1.0 fails. The table above is unchanged by that (measured
  again): `Panic` is still one copy's class.

## 4. The receiver decides an `Outcome`'s chain (#237)

_Decided by the owner on 2026-11-30, for every main enum
([enum, decision 5](./enum.md#5-the-receiver-decides-237))._

- **Methods:** `and` and `andThen` share the error and the payload with their
  step, `or` and `orElse` the value and the payload, and `recover` the value.
  Main keeps the receiver's, and takes the step's only where the receiver's is
  `never`. Before, they were fixed to the class's, so a step couldn't supply
  one: `Ok(1).andThen(() => Err("bad"))` didn't type-check.
- **Two shared parameters are decided apart.** A receiver with a payload and no
  error takes the step's error, and rejects another payload. Both are in one
  union of two of the step's type,
  `mini.Outcome<U, SelfE | Nothing, SelfP | Nothing> | mini.Outcome<U,
  Decided<SelfE, ArgE>, Decided<SelfP, ArgP>>`, with one `Nothing`.
- **`readers` are `ok`, `err` and `panicked`,** so a receiver that a predicate
  narrowed is read through them, not from its variant.
- **`unknown` isn't open.** A boundary's payload is `unknown`, which any step's
  fits, and stays it.
- **Ruled out: joining** (#241, never merged): inferring from the two together
  dropped a value's optional fields and made `Map<any, any>` of a fallback.
- **Terminals wait.** `unwrapOr` and `unwrapOrElse` stay fixed to the class's
  types. A form for them (`T | Decided<SelfT, ArgT | Nothing>`) was built and
  reverted: it broke calls main accepts
  ([#237](https://github.com/ben-laird/sekhmet/issues/237) lists them).
- **The costs,** each of which compiled before:
  - **A union of receivers whose arms disagree** on a shared type takes no step,
    where one that fits every arm gave an `Outcome` of each:
    `andThen(() => { throw … })` (and `orElse`, `recover`), a step declared with
    no error (or value, or payload) of its own, `or(Ok([]))` on
    `Outcome<number[], E> | Outcome<string[], E>`, and the same with explicit type
    arguments. Naming the receiver's type (`andThen<string, A | B>(…)`) or
    annotating it compiles.
  - **A union where one arm's type fits the other's** takes the wider:
    `or(Ok(new Timeout()))` on `Outcome<Timeout, E> | Outcome<Missing, E>` is an
    `Outcome<Missing, …>`, where it was one of each arm.
    So a result can be wider than one arm of its receiver.
  - **Generic code over `T | null`, `E | NotFound` or `P | Crash`:** after one
    step that supplies only one part and one that supplies only the other
    (`both.and(step).and(Err(new NotFound()))`, where `step` fails with `E`), a
    step that leaves the type open (`Ok(1)`) no longer fits. An annotation on the
    chain's result doesn't help; one on what that step returns does
    (`(): Outcome<number, never, never> => Ok(1)`), or naming the receiver's type
    (`and<number, E | NotFound>(Ok(1))`). An `instanceof` on what `unwrapErr`
    gives doesn't narrow it to `E` in the other branch.
  - **A generic step passed by name** fills an open parameter with `unknown`, or
    with its own constraint, where it gave `never`, on a half-open receiver too:
    a boundary's `Outcome<number, never>` and `andThen(parse)` is an
    `Outcome<number, unknown>`, whose `unknown` then accepts any later error.
    `(n) => parse(n)` is `never`.
  - **A `Pick`, `Omit` or `Partial` of an `Outcome`** can't be called through,
    nor a method pulled off its receiver (`const { or } = outcome`).
    `ReturnType<Outcome<T, E>["or"]>` is an `Outcome` of `unknown`s.
  - **A subclass that overrides one of these methods** repeats its signature.
  - **TypeScript 5.8 and older** reject a fresh literal, tuple or tagged object
    from all five (`mode.or(Ok("off"))`); `Ok<"on" | "off">("off")` compiles.
  - **In generic code** an inferred result shows `Decided<E, E>`, which is
    assignable both ways.
