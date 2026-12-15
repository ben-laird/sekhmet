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
  the `Outcome<_, _, unknown>` (since
  [decision 8](#8-outcome-has-two-variants-okt-and-panickedp-311),
  `Outcome<_, unknown>`) in every package's signatures (issue's
  `Attempt`, schema's `parse`, lifetime, machine, breaker), and an `Outcome`
  can be built by hand.
- **`asPanic({ thrown, name })` is the one way a foreign value becomes a
  `Panic`**, exported for code that names a throw of its own inside a boundary
  (lifetime's `CleanupFailed`), so no second, weaker describer is needed. A
  boundary calls it with the default name. It remembers nothing: lifetime's
  wrappers are made before the boundary sees the raw value, so a per-runtime
  memory of wrappers would not cover them unless it were shared.
- **An `AggregateError` is foreign**, including the one a vow's `resolve`
  throws for several dependents. No error class is special. _(Since
  2026-12-03, vow throws a `Panic (vow/DependentsThrew)` there instead,
  reported as itself: [vow 9](vow.md#9-several-throws-are-one-panic-with-an-issue-cause-164).)_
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
  their own class's private brand, as before, so they still know one copy
  _(superseded for `isPanicHookFailure` by
  [decision 5](#5-panics-own-panics-carry-issues-and-the-default-hook-renders-them-164-276):
  it reads its cause issue's code, and crosses copies)_. _(Note, 2026-12-03:
  workflow's `is…Panic` guards moved the same way in #164's step 4, on
  workflow's own branch: they recognize a panic by its cause issue's code, so
  they cross copies too.)_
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
  `isPanicHookFailure` _(done for `isPanicHookFailure` by
  [decision 5](#5-panics-own-panics-carry-issues-and-the-default-hook-renders-them-164-276))_.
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

## 5. Panic's own panics carry issues, and the default hook renders them (#164, #276)

_Decided by the owner on 2026-12-03 (#164, step 4; #276). Implemented the same
day._

Step 4 of #164 makes an issue (`@sekhmet/issue`) the cause of Sekhmet's own
panics. In this package that means three things.

- **The default hook renders an issue cause with issue's `render`.** For a
  `Panic` whose cause `isIssue`, `defaultPanicHook` writes one string: the
  usual `panicked: <name>: <message>` header and frames, then `render`'s text
  (`code: message`, hint, docs and the `caused by` chain) on the lines below
  _(superseded 2026-12-04 by the layout bullet below: the issue goes between
  the header and the frames)_.
  Before, an issue was an object cause with no stack, handed to the console,
  which dumped its struct as `{ [Symbol(@sekhmet/struct@1)]: … }`. Every other
  cause prints as before.
  - **Layout (owner, 2026-12-04):** the issue's rendered block goes right
    under the `panicked:` header, before the stack frames: header, then the
    issue (less its heading when the panic's message already says it), then
    the frames. **Why:** the what before the where. A reader sees what went
    wrong, and how to fix it, next to the header, instead of below a stack
    that can run to dozens of lines; and an issue's indented `hint:` or
    `docs:` line no longer follows the frames, where it read as one of them.
    It stays one `console.error` string. A payload whose header can't be read
    keeps its stack whole, with the issue after it.
  - **Why `render`:** it is the issue's own text, so a report reads the same
    as anything else that prints the issue. `isIssue` recognizes an issue by
    its shape ([issue's decision 27](./issue.md#27-an-issue-is-recognized-by-its-shape-owner-2026-12-03)),
    so another copy's renders too.
  - **It never throws:** `isIssue` and `render` are total. An issue that
    passes `isIssue` and then throws when `render` reads it prints
    `<an issue that couldn't be read>`, and the console guard for other causes
    stays. _(Refined the same day, in review: the hook reads the cause once
    with `readIssue` and renders that snapshot, so a cause that changes
    between reads renders as it was read.)_
  - **No repeated heading** (owner, 2026-12-03, in review): when the panic's
    message starts with the issue's message, the hook leaves out `render`'s
    first line (`code: message`), which would say it twice: a panic raised
    with no message, and one whose message adds lines of facts after the
    issue's (as workflow's do). The hint, docs and `caused by` chain still
    print. An empty issue message never counts as repeated.
  - **Panic now depends on issue,** directly. Issue depends on primordials
    alone, so the graph stays one-way: primordials → issue → panic.
- **Panic's own panics carry issues, coded `panic/<Name>`,** through issue's
  `raiseToPanic`, so each panic is named after its code:
  - `panic/HookFailure`: the panic a boundary throws when its hook
    throws, `Panic (panic/HookFailure)` (it was `Panic (PanicHook)`,
    with the plain `{ payload, thrown }` as its cause). The issue's value is
    that `PanicHookFailure`. The code is `panic/HookFailure` (owner,
    2026-12-03, in review), not `panic/PanicHookFailure`, which repeated the
    package's name; the type keeps its name `PanicHookFailure` _(renamed
    `HookFailureInfo` by [decision 7](#7-a-fact-record-is-named-codeinfo-164))_. The panic's
    message names both values, `The panic hook threw <thrown> while
    reporting <payload>.`, each described as a foreign throw's message is:
    `render` prints wording, not values, so without that the report would
    lose what the console used to print from the plain cause. Describing
    never throws, whatever the hook threw (it was `the panic hook threw
    while reporting a panic`). The issue's message is the stable `The panic
    hook threw while reporting a panic.`
  - `panic/RuledOutErr` _(superseded: removed with the `Err` variant by
    [decision 8](#8-outcome-has-two-variants-okt-and-panickedp-311))_:
    `panicResult` and `fromCaught` handed the `Err` their type rules out (they panicked as `Panic (Outcome)` with no cause).
    The value is `{ conversion, error }`. The panic's message is the old one,
    `<conversion> got an Err, which its type rules out: <error>`, with the
    error described totally (`String(error)` threw for some errors); the
    issue's is the stable `A conversion whose type rules out an Err got
    one.`
  - **Messages** (owner, 2026-12-03, in review): an issue's message is
    stable, neutral wording with no runtime values; the panic's message is
    the context text, passed to `raiseToPanic`, and defaults to the issue's.
  - The foreign wrapper, `Panic (Foreign)`, is not one of them: its cause is
    the thrown value by [decision 1](#1-foreign-throws-are-wrapped-at-the-boundary-164),
    and `asPanic({ thrown, name })` keeps that public contract.
- **`isPanicHookFailure` recognizes a hook failure by its cause issue's
  code** (#276). _(Superseded by [decision 9](#9-a-panic-is-read-through-an-info-accessor-that-hands-out-a-main-option-346): `hookFailureInfo`
  recognizes it the same way and hands out the info as an `Option`.)_ It checks `instanceof Panic` (which crosses copies since
  [decision 4](#4-a-panic-is-recognized-across-copies-270)), then reads the
  cause once with `readIssue` inside a `try`/`catch`, since the `cause` getter
  runs code, and accepts the code `panic/HookFailure` with a value that
  holds `payload` and `thrown`. It narrows to
  `Panic<Issue<HookFailureInfo>>` (the mini `Issue`: another copy's issue is
  an instance of neither class), so a caller reads `value(payload.cause)`, or
  `Issue.fromMini(payload.cause).value()` in main.
  - **Why the value check:** the narrowed type promises `payload` and
    `thrown`, and a check of the code alone would hand a caller a value it
    can't read them from.
  - **Accepted cost:** a `Panic` built by hand with that cause passes, so the
    old "a `Panic` built by hand … is not one" promise is dropped. The private
    brand it replaces knew one copy only.
  - **Callers:** machine's engine and breaker (both unpublished) read the
    payload through `value`, a compile fix.
- **Breaking:** the hook failure's name and cause, and the guard's narrowed
  type, change, so the release is breaking (`feat!`).

## 6. `describeThrown` is public (#164)

_Decided by the owner on 2026-12-04 (#164, step 4). Implemented the same day._

`describeThrown(thrown: unknown): string`, exported from `@sekhmet/panic`,
`@sekhmet/panic/mini` and `@sekhmet/panic/mini/describe`, describes any value
as text and never throws. Other packages build their panic messages from
runtime values with it.

- **Why:** one tested implementation for every package. A panic message that
  names a runtime value can't trust its type: a JavaScript caller can pass a
  Symbol or a hostile object where a string is typed, and a template literal
  or `String(value)` then throws a `TypeError` instead of the panic. Panic
  already had a total describer for its wrapper, its hook failure and
  `panic/RuledOutErr`; each package writing its own would repeat that work,
  each with its own gaps.
- **The contract:** an error-like object (a string `message`) reads as
  `name: message`, any other object as its tag (`[object Object]`), without
  calling `toString` or `valueOf`, and a primitive as `String(value)`, with
  the empty string as `an empty string`. Every read survives a throw: a Proxy
  whose traps throw, a revoked Proxy, a throwing getter or
  `Symbol.toStringTag`, and a null-prototype object; one that can't be read
  at all is `an unreadable object`. Pinned in `src/mini/describe.test.ts`.
- **Text only:** the internal reader also returns the value's own stack
  frames, which the hook and `asPanic` use to place a report. The public
  function returns just the text, the one thing a message needs, so the
  frames' layout stays free to change. The reader is renamed `readThrown`
  and stays internal.
- **Workflow's own describer is a deliberate exception.**
  `packages/workflow/src/workflow-panic/describe.ts` (`describeValue`,
  `displayText`) renders a value's contents, bounded in depth, entries and
  length, where `describeThrown` gives an object's tag. `unreachable` and
  the invariant checks print the value that broke the invariant (the
  `actual` and `expected` of `invariantEqual`), and `[object Object]` would
  lose exactly what the reader needs; it never throws either. Other
  packages name a value in a message with `describeThrown`.

## 7. A fact record is named `<Code>Info` (#164)

_Decided by the owner on 2026-12-04 (#164's wave-2 review). Implemented the
same day._

The record an issue holds as its value is named after the issue's code, plus
`Info`, and exported only when callers read it: a guard narrows to it, or the
docs show reading it.

- **`PanicHookFailure` is renamed `HookFailureInfo`,** after its code
  `panic/HookFailure`, with no alias. It stays exported, since
  `isPanicHookFailure` narrows to `Panic<Issue<HookFailureInfo>>`. The guard
  keeps its name: it recognizes the panic, not the record. _(Superseded by
  [decision 9](#9-a-panic-is-read-through-an-info-accessor-that-hands-out-a-main-option-346): the guard is now the accessor `hookFailureInfo`,
  named after the record it hands out.)_
- **`panic/RuledOutErr`'s value is `RuledOutErrInfo`,** and stays private:
  nothing narrows to it. _(Superseded: the issue is gone since
  [decision 8](#8-outcome-has-two-variants-okt-and-panickedp-311).)_
- **Why:** one rule for every package's facts, so a reader finds the record
  for `enum/UnexpectedVariant` or `workflow/Todo` by the code alone
  (`UnexpectedVariantInfo`, `TodoInfo`), as workflow's
  [decision 4](./workflow.md#4-the-records-are-named-info-owner-2026-12-04-164) already named its records.

## 8. `Outcome` has two variants, `Ok(T)` and `Panicked(P)` (#311)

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

## 9. A panic is read through an info accessor that hands out a main `Option` (#346)

_Decided by the owner on 2026-12-13
([#346](https://github.com/ben-laird/sekhmet/issues/346)). Implemented the
same day._

Every exported panic guard (`is…Panic`, `isPanicHookFailure`) is replaced by
an info accessor, `<code>Info(thrown: unknown): Option<<Code>Info>`, named
after the issue's code with an `Info` suffix. It returns `Some` of the typed
info record, the issue's value, when `thrown` is that panic, and `None`
otherwise: for anything that isn't a `Panic`, a `Panic` whose cause isn't an
issue with that code, a value without the record's fields and types, and a
cause whose reads throw. It recognizes the panic exactly as the guard did
(`instanceof Panic`, then the cause read once with `readIssue` inside a
`try`/`catch`, its code compared and the value's fields checked), so it works
across copies and never throws. The guards are removed outright, with no
alias (pre-1.0).

| Removed guard          | Accessor                  | Package             |
| ---------------------- | ------------------------- | ------------------- |
| `isPanicHookFailure`   | `hookFailureInfo`         | `@sekhmet/panic`    |
| `isTodoPanic`          | `todoInfo`                | `@sekhmet/workflow` |
| `isUnimplementedPanic` | `unimplementedInfo`       | `@sekhmet/workflow` |
| `isUnreachablePanic`   | `unreachableInfo`         | `@sekhmet/workflow` |
| `isInvariantPanic`     | `invariantInfo`           | `@sekhmet/workflow` |
| `isSetupTeardownPanic` | `setupTeardownFailedInfo` | `@sekhmet/lifetime` |

- **Why:** a guard narrowed to a `Panic` of the **mini** `Issue`, since that
  is what `raiseToPanic` stores and another copy's issue has no methods, so
  a main caller had to write `Issue.fromMini(p.cause).value()` to reach the
  info it wanted. The info is what every caller read; the accessor hands it
  out directly, as data, and never hands out another copy's issue.
- **What it hands out:** a package with no main/mini split hands out the
  main `Option` (workflow, lifetime); a split package puts the accessor in
  mini, returning the mini `Option`, and main returns the main one
  ([the patterns skill](../../.claude/skills/patterns/reference.md), "What a package hands out").
  Panic's root is hand-written, so its main `hookFailureInfo` is
  `Option.fromMini(mini.hookFailureInfo(thrown))`.
- **Every guard had typed info,** so the fork the issue raised (an accessor
  returning `Option<Issue<unknown>>` for a panic with no typed info) did not
  arise.
- **The value check is a type predicate** on the info record
  (`isHookFailureInfo`, workflow's `matchesShape` over each record's
  `InfoShape`), private to its package, so the accessor needs no cast.
- **Breaking** for panic, workflow and lifetime (`feat!`).
