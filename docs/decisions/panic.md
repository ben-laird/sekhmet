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
  primordials', so a copy means a copy of primordials, not of this package;
  since [decision 4](#4-a-panic-is-recognized-across-copies-270),
  every copy's `Panic` counts, and the check is the class's own `instanceof`)_. The check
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
  needed no new export _(superseded by [decision 4](#4-a-panic-is-recognized-across-copies-270): it is `instanceof Panic`)_.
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
  again): `Panic` is still one copy's class _(superseded by
  [decision 4](#4-a-panic-is-recognized-across-copies-270): its last row is 1, 1 and
  no wrapper from 0.1.2 on)_.

## 4. A `Panic` is recognized across copies (#270)

_Decided by the owner on 2026-11-30 (#270, option 1: "Yes, let's recognize
panics across copies"). Implemented the same day, for primordials 0.1.2 and
panic 0.6.1._

Every panic carries a registered, versioned mark, `Symbol.for("@sekhmet/panic@1")`,
and `Panic` has a `Symbol.hasInstance` that reads it. So any copy's `instanceof
Panic` accepts any copy's panics, and so does everything that asks it: the
boundary's wrapping and report-once, `asPanic`, the default hook, and issue's
`fromPromise`.

- **Why:** npm and Bun load two copies of primordials whenever an app installs
  it directly beside another sekhmet package. `jsr add` makes an alias folder,
  and packages depend on each other under their `@jsr` names. With primordials
  0.1.1, a workflow panic was then not `instanceof` the app's `Panic`, a
  boundary wrapped the app's panics, and `fromPromise` settled one as an `Err`
  and reported nothing (measured 2026-11-30 on npm and Bun with the published
  packages).
- **It changes
  [primordials' decision 1](./primordials.md#1-copies-of-the-package-share-structs-key-164)
  for `Panic` only.** That decision says `instanceof` and types stay each copy's
  own. Every other class's `instanceof`, and every type, still do.
- **A subclass keeps the ordinary prototype check.** It inherits the static
  `hasInstance`, which asks the mark only when `this` is `Panic` itself.
  `isTodoPanic` and the other `is…Panic` guards, and `isPanicHookFailure`, read
  their own class's private brand, as before, so they still know one copy.
- **The mark is the copy's own brand check, not a flag.** It is a method that
  takes a value and says whether it holds that copy's private field. A flag
  would be inherited by `Object.create(Panic.prototype)` and read through a
  Proxy. `isPanic` on main refused both (decision 1), and still does;
  `instanceof` accepted both, and now agrees. The same goes for `Object.create(panic)`
  and for a structured clone or revived JSON object, which never had the mark.
- **A marked value must be an `Error` of this realm.** The symbol is shared by
  every realm of an agent, so without that check a panic from an iframe or
  `vm` would be recognized. Decision 1 makes it foreign, and code that gets a
  `Panic` may ask `instanceof Error` of it (the default hook does). This is the
  conservative choice, confirmed by the owner on 2026-12-01; the struct key, by
  contrast, does cross realms.
- **The private brand is tried first,** so this copy's own panics never read the
  mark. `instanceof Panic` never throws: a Proxy trap or forged mark that does
  is a miss. It may run a foreign Proxy's `get` and `getPrototypeOf` traps,
  which `isPanic` didn't; wrapping the value read it anyway.
- **It isn't a secret**, as the struct key isn't: code that sets out to forge a
  panic can.
- **The mark is on the prototype, put there by the first construction.** One
  hidden method costs an instance nothing, so a panic prints, compares, spreads
  and clones as before (Node's and Bun's inspection were diffed). Defining it
  at class scope would be simpler, but a static block is a side effect that
  stops tree-shaking: an unused `Panic` import cost 957 bytes minified in place
  of 0. `isolatedDeclarations` refuses a computed method.
- **`hasInstance` returns `boolean`, not a type predicate.** TypeScript then
  narrows as for any class: `unknown` to `Panic<any>`, a union to its `Panic`
  member, a subclass to itself. An inherited predicate would have narrowed
  every subclass to `Panic`. A value whose type names two copies' `Panic`s is
  narrowed to one of them though either may be there at runtime; types don't
  know about the mark.
- **What crosses:** `message`, `stack`, `name`, `cause`, `id`, `timestamp` and
  `check` (the getters are the panic's own class's), the metadata registry
  (keyed by `id`) and report-once (keyed by identity).
- **What doesn't:** the guards above, a direct call of one copy's getter on
  another's panic, and TypeScript's `Panic` types, whose private field is each
  copy's own. The owner left the guards for #276 (2026-12-01), which blocks
  publishing machine and breaker, the only other packages that call
  `isPanicHookFailure`.
- **The published 0.1.1 has no mark.** Beside it, both copies behave as before:
  each recognizes only its own, and nothing crashes. Panic 0.6.0 doesn't read
  the mark, so its boundaries wrap the other copy's panics even when
  `instanceof` accepts them. Update the packages together.
- **Patches, not minors** (owner, 2026-12-01), though `instanceof Panic` now
  refuses Proxies and prototype look-alikes: boundaries already refused them,
  and the published `^0.1.1` and `^0.6.0` ranges take a patch, so the fix
  reaches users without a release of every dependent.
- **The number is the mark's contract:** what one copy may assume of another's
  panic. Different numbers don't recognize each other, so a bump is breaking.
- **Tests:** a `?copy` import loads a second module instance on Deno. `deno
  bundle`, which the compat suites use, merges it, so those tests are ignored
  there and a stand-in class with the mark covers the other engines. The compat
  smoke test crosses two real copies on them, once a release has the mark.
- **Ruled out:** documenting it and telling users to import `Panic` from
  `@sekhmet/panic` (#270, option 2).

Cost: median ns per operation, 7 processes each, alternating, main against this
(2026-11-30, Apple silicon, a busy machine). `catchUnwind` runs under a silent
hook. A second copy of main moved by 3% or less everywhere.

| Operation                          | Node 26         | Deno 2.9         | Bun            |
| ---------------------------------- | --------------- | ---------------- | -------------- |
| `new Panic`                        | 2,624 to 2,576  | 2,337 to 2,363   | 879 to 885     |
| `new` of a subclass                | 2,792 to 2,745  | 2,421 to 2,532   | 896 to 900     |
| `instanceof Panic`, its own        | 1.7 to 2.4      | 1.7 to 1.6       | 0.6 to 14      |
| `instanceof Panic`, a subclass's   | 2.1 to 2.6      | 2.1 to 1.7       | 0.6 to 15      |
| `instanceof Panic`, an `Error`     | 2.1 to 28       | 2.1 to 28        | 0.1 to 46      |
| `instanceof Panic`, a plain object | 1.7 to 25       | 1.7 to 24        | 0.1 to 32      |
| `instanceof Panic`, a primitive    | 1.3 to 1.6      | 1.3 to 1.4       | 0.1 to 14      |
| `instanceof` a subclass, hit       | 1.7 to 27       | 1.7 to 23        | 0.6 to 28      |
| `instanceof` a subclass, miss      | 2.5 to 27       | 2.5 to 23        | 0.1 to 29      |
| `catchUnwind` of a new `Panic`     | 6,488 to 6,609  | 19,278 to 19,383 | 2,413 to 2,402 |
| `catchUnwind` of a reported one    | 214 to 206      | 126 to 125       | 296 to 317     |
| `catchUnwind` of an `Error`        | 11,807 to 9,652 | 29,756 to 26,507 | 5,837 to 4,908 |
| `catchUnwind` of a string          | 9,541 to 7,492  | 28,705 to 25,565 | 3,631 to 2,711 |
| `catchUnwind`, no throw            | 70 to 72        | 58 to 58         | 111 to 111     |

`instanceof` is slower wherever it misses, and for every subclass check, by 14 to
46 ns; a custom `hasInstance` isn't inlined as the ordinary check is. Nothing in
sekhmet asks it except about a throw, where it is lost in the cost of throwing. A
foreign throw is 11 to 25% cheaper, since the check no longer throws a
`TypeError` of its own to find out. Construction and catching a panic are
within the noise: the largest, a subclass on Deno, is 4.6%, with main's own
second run at 2.3%; Bun's reported panic is 7%, inside its spread. Minified, a
bundle that uses `Panic` grows from 588 to 992 bytes (esbuild), and one that
doesn't stays at zero.

## 5. The receiver decides an `Outcome`'s chain (#237)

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
- **A known bug: a wrong step can compile**
  ([#285](https://github.com/ben-laird/sekhmet/issues/285)). In code generic
  over the receiver's types, after a step that fits, on a value that an earlier
  step returned, a step of another type parameter is accepted: `kept.orElse(() =>
  next)` and then `kept.orElse(() => other)`, where `kept` is
  `o.orElse((e) => Err(e))` and `other` an `Outcome<U, E, P>`. The result is typed
  as the receiver's `T` and holds a `U` at runtime. It holds for all five methods,
  and for the value, the error and the payload alike, after a conditional of `kept`
  and a step on it, and for a step on another value of `kept`'s type, later in the
  same function or in another method of a class whose type parameters they are.
  **This decision introduces it for `Outcome`**: the signatures before it rejected
  each of these. TypeScript reuses a relation it checked once for type parameters
  in the same positions, and the first alternative gives both calls the same
  target. So one written before the step that fits is rejected, unless the function
  has no result type and returns the fitting one first, which TypeScript then
  checks first. A step alone is rejected, and so is one of a concrete type, one on
  the receiver itself, and one in another generic function. Annotating `kept`, or what the second step gives, or the function's
  result where it holds that, with the receiver's types rejects it; a result of
  `unknown` doesn't. _Known and accepted by the
  owner, 2026-12-01 (#285), while a form is looked for that avoids it._
- **The costs,** each of which compiled before:
  - **A union of receivers whose arms disagree** on a shared type takes no step,
    where one that fits every arm gave an `Outcome` of each:
    `andThen(() => { throw … })` (and `orElse`, `recover`), a step declared with
    no error (or value, or payload) of its own, an `any` argument, `or(Ok([]))` on
    `Outcome<number[], E> | Outcome<string[], E>`, and, with an explicit type
    argument (`andThen<string>(…)`), a step that throws or is declared so. Naming
    the receiver's type (`andThen<string, A | B>(…)`) or annotating it compiles.
    Arms disagree where TypeScript infers no one type for both, as for two
    unrelated classes, or `number` and `string`. It does for literals of one
    primitive, `true` and `false`, a type and `null`, `any` or `unknown`, and
    object types whose fields are all optional, whose steps compile.
  - **A union where one arm's type fits the other's** takes the wider:
    `or(Ok(new Timeout()))` on `Outcome<Timeout, E> | Outcome<Missing, E>` is an
    `Outcome<Missing, …>`, where it was one of each arm.
    So a result can be wider than one arm of its receiver.
  - **Generic code over `T | null`, `E | NotFound` or `P | Crash`:** after one
    step that supplies only one part and one that supplies only the other
    (`both.and(step).and(Err(new NotFound()))`, where `step` fails with `E`), a
    step that leaves the type open (`Ok(1)`), in one arm or whole, no longer fits.
    Where the chain's result is annotated, one part is enough, after a step that
    leaves the type open or has all of it:
    `return o.and(Ok(1)).and(step).and(Ok(1))`. There, a `const` for the chain that
    the function then returns compiles. In both, an annotation on what the open
    step returns does (`(): Outcome<number, never, never> => Ok(1)`), or naming the
    receiver's type (`and<number, E | NotFound>(Ok(1))`).
  - **Narrowing to a type parameter** after any step, in generic code over such a
    union: `instanceof`, `typeof` and `Array.isArray` on what `unwrapErr` (or
    `unwrap`, or `unwrapPanicked`) gives, or on what a later callback is handed
    (`orElse((e) => e instanceof NotFound ? Ok(1) : Err(e))`, `mapErr`,
    `isErrAnd`), don't leave `E` in the other branch. `=== null` and
    `=== undefined` do. An annotation on the step's result does too.
  - **`await`** of a generic value after a step is an `Awaited<Decided<T, T>>`,
    which isn't an `Awaited<T>`: annotate the value (`const value: T = …`) first.
  - **A generic step passed by name** fills an open parameter with `unknown`, or
    with its own constraint, where it gave `never`, on a half-open receiver too:
    a boundary's `Outcome<number, never>` and `andThen(parse)` is an
    `Outcome<number, unknown>`, whose `unknown` then accepts any later error.
    `(n) => parse(n)` is `never`. A result annotated with another type
    (`Outcome<number, NotFound>`, or the `never` it was) is rejected.
  - **A generic step passed by name to a generic receiver** doesn't give back the
    receiver's types: `o.andThen(parse)` on an `Outcome<T, E, P>` is an
    `Outcome<T, Decided<E, unknown>, Decided<P, unknown>>`, which isn't an
    `Outcome<T, E, P>`, so a result annotated as one is rejected. The same goes
    for `orElse(refuse)` and `recover(rescue)`, wherever a type the method shares
    is a type parameter. A chain that goes on from one is rejected too, where the
    next step is a constructor (`.andThen((t) => Ok(t))`, `.or(Ok(t))`,
    `.andThen(() => Err(e))`), a generic step in a callback
    (`.andThen((t) => parse(t))`) or a callback that takes an `E`
    (`.inspectErr(log)`). A declared step (`.and(step)`) or another by name isn't,
    if the result isn't annotated. `(t) => parse(t)` in the first place gives the
    receiver's types.
  - **A `Pick`, `Omit` or `Partial` of an `Outcome`** can't be called through,
    nor a method pulled off its receiver (`const { or } = outcome`).
    `ReturnType<Outcome<T, E>["or"]>` is an `Outcome` of `unknown`s.
  - **A subclass that overrides one of these methods** repeats its signature.
  - **TypeScript 5.8 and older** reject a fresh literal, tuple or tagged object
    from all five (`mode.or(Ok("off"))`); `Ok<"on" | "off">("off")` compiles.
  - **In generic code** an inferred result shows `Decided<E, E>`, which is
    assignable both ways.
