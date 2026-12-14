---
kind: reference
---

# Glossary

The terms Sekhmet's packages share, each named the way the code names it. A
term that belongs to one package is defined in that package's glossary, and
each entry here links the package that owns it for the detail.

## Language

### Ubiquitous language

The names a domain's concepts go by, used the same way in the code, its docs
and its discussion. Each term is a named concept in the code, and the code
and its glossary entry change together; when they disagree, one of them is a
bug.

### Glossaries

A page of a language's terms. Every package keeps its own in
`docs/glossary.md`, and this page keeps the terms they share, which a package
glossary links to rather than redefining (see
[CONTRIBUTING.md](../CONTRIBUTING.md#documenting-your-change)).

## Values

### Enum

`Enum<T>`, from `@sekhmet/enum`: the class whose instance holds exactly one
[variant](#variant) of the union `T`. `Option`, `Result` and every other enum
in Sekhmet extend it, and each is structured like `Option`: a `…Variants`
type, a constructor per variant, and predicates, accessors and unwraps. An enum
never changes; a [slot](#slot) holds one and replaces it (see
[enum's glossary](../packages/enum/docs/glossary.md#the-enum-model)).

### Variant

One state an enum can be in: a tuple of its kind, the string that names it,
and an optional value (`["Some", 1]`, `["None"]`). A union of variant tuples
describes every state a type can be in.

### Narrowing

Telling the compiler which variant a value holds, with a type guard such as
`isSome`, `isOk` or enum's `isolate`, or exhaustively with `match`. An enum's
guard narrows its type parameters too, and a narrowing stays true only on a
value that never changes, which is why changing things hand out
[snapshots](#snapshot) (see
[enum's glossary](../packages/enum/docs/glossary.md#narrowing-and-matching)).

### Unwrap

Taking the value out of the variant that holds it, and panicking on any
other: `unwrap`, `expect` with a message, `unwrapErr`, `expectReady`;
`unwrapOr` and `unwrapOrElse` fall back instead. Unwrapping a
[Panicked](#panicked) rethrows its payload unchanged, and a `Vow` has no
unwrap, since a pending vow has no value (see
[enum's glossary](../packages/enum/docs/glossary.md#operations)).

### Option

`Option<T>`, from `@sekhmet/enum/option`: a value that may be missing,
`Some(value)` or `None()`. A schema's options, the checks passed to a schema,
are a different thing (see
[enum's glossary](../packages/enum/docs/glossary.md#the-enums)).

### Result

`Result<T, E>`, from `@sekhmet/enum/result`: an expected failure as a value,
`Ok(value)` or `Err(error)`. Fallible code returns one rather than throwing,
since a throw means [panic](#panic) (see
[enum's glossary](../packages/enum/docs/glossary.md#the-enums)).

### Either

`Either<L, R>`, from `@sekhmet/enum/either`: a value of one of two types where
neither side is the error, `Left(value)` or `Right(value)`. An
[Outcome](#outcome)'s `recover` and `flatten…` functions use it to keep two
layers' errors apart (see
[enum's glossary](../packages/enum/docs/glossary.md#the-enums)).

### Poll

`Poll<T>`, from `@sekhmet/enum/poll`: whether work has finished,
`Ready(value)` or `Pending()`. A vow's and a dispatch signal's `poll()` read
their state now as one, never waiting; sync work reads its result with
`expectReady`, or as an `Option` with `ready` (see
[enum's glossary](../packages/enum/docs/glossary.md#the-enums)).

### Struct

`Struct<T>`, from `@sekhmet/primordials`: a base class that keeps one value,
its params, under a symbol key instead of a named property, read with
`getStructParams`. Copies of the package share the key, so each reads the
other's structs. Its params are [subtle API](#subtle-api), readable and
writable by any code. Enums, recoveries, effects and fibers are built on it (see
[primordials' glossary](../packages/primordials/docs/glossary.md)).

### Snapshot

An immutable value of something's state at one moment, so a narrowing on it
stays true: what a [slot](#slot)'s `state()` hands out, and machine's `State`, which a breaker's `BreakerState` is. The thing itself changes by taking a new snapshot, never
by changing an old one (see
[machine's](../packages/machine/docs/glossary.md#types)).

### Slot

A place that holds an [enum](#enum) and can change which value it holds, since
an enum itself never changes: enum's `OptionSlot` and `LatchSlot`. Writing to
one replaces what it holds, its predicates are booleans that don't narrow, and
its `state()` hands out a [snapshot](#snapshot) (see
[enum's glossary](../packages/enum/docs/glossary.md#slots)).

### Variance

Whether a type can be widened along a type parameter. A value that is only
read is covariant (`Vow<out T>`, `Issue<out T>`, `DispatchSignal<T>`,
`Machine`, a `Schema`'s output and error), so a `Vow<Cat>` is a
`Vow<Animal>`; one that changes in place or is written to is invariant (an
`OptionSlot<T>`, a `LatchSlot<A, I>`, a machine's `Writer`, a lifetime's
cause type).

## Forms

### Main and mini

The two forms of a large feature. Mini (`…/mini`) is tree-shakable free
functions that take the value first (`map(option, f)`); main is a class
generated from mini that extends the mini class with every operation as a
method (`option.map(f)`). A small feature is flat, with no split, and a
package hands out main values from its main and wherever it has no split,
while its parameters keep mini types, which accept both. By rule, the two are
to behave the same (timing, order, steps, calls, laziness, throws, reporting and
the types a call infers) except for the values they hand out: their class, and
so a new object where one is converted, and an adapter in place of a callback
whose arguments are.
Converting may take time (owner, 2026-12-01; see
[CONTRIBUTING.md](../CONTRIBUTING.md#main-is-generated-from-mini)).

### fromMini

The static method of each main class that gives a main view of a mini value,
sharing its state (`Option.fromMini(miniOption)`); a main value converts to
itself. A package converts once with it, at its public boundary (see
[enum's glossary](../packages/enum/docs/glossary.md#operations)).

## Panics

### Panic

Two senses, one idea. To panic, in Rust's sense, is to stop because the
program is wrong, such as a broken invariant, never for an expected failure,
which is a [Result](#result): in Sekhmet, `throw` means panic. The `Panic`
class is the structured throw for it, an `Error` with a name, a typed cause
and a unique id (see
[panic's glossary](../packages/panic/docs/glossary.md#panics)). It lives in
`@sekhmet/primordials/panic`, as `panic!` lives in Rust's `core`, and is
imported from `@sekhmet/panic`, which re-exports it and handles panics. Two
copies of primordials recognize each other's panics: `instanceof Panic` reads
the [panic mark](../packages/primordials/docs/glossary.md).
[#164](https://github.com/ben-laird/sekhmet/issues/164) decides that
Sekhmet's own code throws only `Panic`s, each caused by an [issue](#issue)
(its codes are listed there). A callback's own throw passes through
unchanged until a [boundary](#panic-boundary) wraps it as a
[foreign throw](#foreign-throw), and the language's `SuppressedError` (a
`using` body and its disposal both throwing) is the engine's. One gap
remains until step 5 of #164: a call that reads a hostile options object,
one whose getter or Proxy trap throws, lets that throw out as it is.

### Payload

The `Panic` a [panic boundary](#panic-boundary) caught, typed `unknown`: the
one that was thrown, or the wrapper of a [foreign throw](#foreign-throw). A
[Panicked](#panicked) holds it, and an unwrap or `resumeUnwind` throws the
same payload on, so it isn't reported twice.

### Foreign throw

A throw, or a rejection, of anything but a `Panic`. The first boundary that
catches one wraps it in a `Panic (Foreign)` whose `cause` is the thrown
value; the wrapper is what is reported and what travels, so `throw` means
panic for code you don't own too (see
[panic's concepts](../packages/panic/docs/concepts.md#a-foreign-throw-is-wrapped)).

### Panic runtime

`PanicRuntime`, made by `definePanicRuntime()`: one [panic hook](#panic-hook)
with the boundary that reports to it and a record of what it has reported.
There is no default or global runtime: a program makes one where it starts
and passes it down, and runtimes never see each other's panics (see
[panic's glossary](../packages/panic/docs/glossary.md#the-panic-runtime)).

### Panic boundary

Where a runtime stops an unwind: `catchUnwind(fn)` runs `fn`, sync or async,
reports what it throws or rejects with, and hands back a [Vow](#vow) of an
[Outcome](#outcome), settled before it returns when `fn` is sync. An API that
runs a callback where no caller is waiting (a listener, a teardown, a promise
continuation) takes `panics: PanicBoundary`, the mini slice of a runtime
(`catchUnwind` and `resumeUnwind`) that main and mini runtimes both satisfy;
one that runs it inside its caller's call lets the panic propagate.

### Panic hook

`PanicHook`: the function a runtime reports a panic to, run at the innermost
of its boundaries that catches it. It only reports; what happens next is
decided on the `Outcome`. A new runtime's hook is `defaultPanicHook`, which
writes to `console.error`, rendering an issue cause with issue's `render`,
and `setHook` and `takeHook` replace it.

### Report once

A runtime reports a panic to its hook once, by identity, however many of its
boundaries it passes through, and never one it resumed. Once is per runtime.
A [foreign throw](#foreign-throw)'s wrapper gives even a primitive an
identity, and a runtime reuses an object's wrapper wherever it catches that
object raw; a primitive thrown raw again is a new panic.

### Double fault

A panic hook that throws while it reports. On sync work the boundary throws a
`Panic (panic/HookFailure)`, caused by an issue with that code
(`hookFailureInfo` reads it), to the next boundary out; on async
work the vow settles `Panicked` first, then the hook failure escapes as an
unhandled rejection. Dispatch and lifetime finish their work before they let
it out (see
[panic's concepts](../packages/panic/docs/concepts.md#when-the-hook-throws)).

## Settling work

### Vow

`Vow<T>`, from `@sekhmet/vow`: a promise-like value that resolves
synchronously, `Pending` until it resolves, then `Resolved` with its value,
with no rejected state. Its dependents run inside the call that resolves it,
so sync work has settled by the time that call returns; other packages say a
vow _settles_. Work that may be sync or async returns one, and `wait` turns
it into a `Promise` (see [vow's glossary](../packages/vow/docs/glossary.md)).

### Outcome

`Outcome<T, P = unknown>`, from `@sekhmet/panic/outcome`: what a panic
boundary settles, `Ok(value)` when the work returned without panicking, or
`Panicked(payload)`. User code returns a `Result`, so fallible work under a
boundary is `Outcome<Result<T, E>>`: an expected failure is `Ok(Err(error))`.
Holding an `Outcome` says a boundary was crossed, and its ordinary
combinators (`map`, `andThen`, …) pass a `Panicked` through untouched (see
[panic's glossary](../packages/panic/docs/glossary.md#outcome)). A nun
stream ends with one too, `Ended(outcome)`: `Ok(Done())`, `Ok(Closed({ by }))`,
`Ok(Err(error))` from `failFast`, or `Panicked`, so an `Ok` end is not a
success until the value inside says so.

### Panicked

The variant that holds a caught panic's [payload](#payload), typed `unknown`:
`Outcome`'s, and the `Panicked` of an enum with its own terminal for it, such
as effect's `FiberError`. It is never an `Err`, and
combinators pass it through; effect's marks a bug the same way without
panic's runtime.

## Problems and recovery

### Issue

`Issue<T>`, from `@sekhmet/issue`: one occurrence of something going wrong,
described: a permanent `code`, a `message`, an optional `hint` and `docs`,
and its typed facts as the value. It never changes, and has no state; it is
the preferred cause of a [panic](#panic) and error of an `Err`.
`raiseToPanic` makes one a panic named after its code (`toPanic` returns
that panic without throwing it), and `isIssue` and `readIssue` recognize one from
any copy of the package (0.6.0 or later) by its shape. A schema's
`SchemaIssue` and `Issues` are schema's own, not `Issue`s (see
[issue's glossary](../packages/issue/docs/glossary.md#issues)).

Sekhmet's own panics pass one ([#164](https://github.com/ben-laird/sekhmet/issues/164)),
each coded `<package>/<Name>`:

| Package    | Codes                                                                                                                                                                                                        |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `enum`     | `enum/UnexpectedVariant`, `enum/ForbiddenVariant` (its unwraps and assert guards)                                                                                                                            |
| `panic`    | `panic/HookFailure`                                                                                                                                                                                          |
| `workflow` | `workflow/Todo`, `workflow/Unimplemented`, `workflow/Unreachable`, `workflow/Invariant`                                                                                                                      |
| `vow`      | `vow/DependentsThrew`                                                                                                                                                                                        |
| `lifetime` | `lifetime/NoDisposeCause`, `lifetime/AsyncCleanupUnderUsing`, `lifetime/SetupTeardownFailed`, `lifetime/CleanupsFailed`                                                                                      |
| `effect`   | `effect/InvalidStepBudget`, `effect/NotAContinuation`, `effect/TasksThrew`                                                                                                                                   |
| `dispatch` | `dispatch/Poisoned`, `dispatch/IllegalConstructor`                                                                                                                                                           |
| `schema`   | `schema/UncopyableSubclass`, `schema/SubclassView`, `schema/AsyncGuard`, `schema/InvalidViewKey`, `schema/MissingToIssue`, `schema/InvalidDivisor`, `schema/AmbiguousWords`, `schema/InvalidWord`            |
| `job`      | `job/NonPlainPlan`, `job/UndeclaredGuardRead`, `job/StepAfterFinish`, `job/CleanupAfterDispose`, `job/NotDisposable`                                                                                         |
| `breaker`  | `breaker/InvalidRetryTimes`, `breaker/MissingRecovery`                                                                                                                                                       |
| `atum`     | `atum/RunawayFlush`, `atum/WriteInMemo`, `atum/CircularMemo`, `atum/Unowned`, `atum/NotPlainData`, `atum/ReaderWrite`, `atum/DraftEscaped`, `atum/NestedUpdate`, `atum/AsyncRecipe`                          |
| `nun`      | `nun/InvalidDelay`, `nun/InvalidAdvance`, `nun/RunawayTimeline`, `nun/InvalidBatchSize`, `nun/InvalidBatchWait`, `nun/InvalidSnapshotDepth`, `nun/ForeignView`, `nun/BoundarySkippedWork`, `nun/TracerThrew` |
| `seshat`   | `seshat/RollbackFailed`, `seshat/CommitHooksThrew`, `seshat/SettleHooksThrew`, `seshat/AsyncBody`, `seshat/NotAResult`, `seshat/TransactionSettled`, `seshat/NotInnermost`, `seshat/WriteDuringRollback`     |
| `thoth`    | `thoth/InvalidKeep`, `thoth/NotInnermostSpan`                                                                                                                                                                |

### Recovery

`Recovery<T, R, E>`, from `@sekhmet/breaker/recovery`: a typed repair, sync
or async, that turns a value `T` into a residue `R`, a `Struct` wrapping
`(value: T) => Vow<Outcome<Result<R, E>>>`; a breaker's guard is one (see
[breaker's glossary](../packages/breaker/docs/glossary.md#recoveries)). It
knows nothing about `Issue`, and lives in breaker until effect's `Effect`
covers it ([#164](https://github.com/ben-laird/sekhmet/issues/164)).

## Access

### Ordinary API

Tier 1 of three: every export path but a `…/subtle` one, and every value
those paths hand out. Holding one never grants more than you were handed,
and nothing reachable from one reaches its package's [intrinsics](#intrinsics)
(see [primordials' concepts](../packages/primordials/docs/concepts.md#access-tiers)).

### Subtle API

Tier 2: a documented way into low-level structure that users reach on
purpose, such as [struct](#struct) params through `getStructParams`, or a
package's optional `@sekhmet/<pkg>/subtle` export. It is public API under the
same compatibility rules as any other, only lower-level, and the one tier
shared across copies of a package and across packages. A package says which
of its guarantees survive a write through it; usually none do.

### Intrinsics

Tier 3: the state a package's guarantees rest on, behind `#private` fields,
closures or a [sealed box](#sealed-box), reached only by that package's own
code in that copy. A value from another copy, or a forged one, fails closed.
Without Hardened JS (SES), no package's intrinsics are shared with another.

### Representation

A tier-1 value that describes something rather than acting on it: a graph
handle, a [snapshot](#snapshot), a trace event or record, a view's `meta`.
Nothing reachable from one is a [capability](#capability), and nothing in one
can be changed.

### Capability

A value whose holder can act with it: a sender that sends, a writer that
writes, a kernel that delivers. Holding a value grants exactly the
capabilities reachable from it, so a package hands out only those it means
to, and never one of its [intrinsics](#intrinsics).

### Sealer

`sealer<F>()`, from `@sekhmet/primordials/seal`: a pair of functions over a
private brand of its own. `seal` puts a value in a [sealed box](#sealed-box);
`unseal` opens only the boxes that sealer made, returning `undefined` for
anything else. Each package keeps its sealers private, so the mechanism is
public and no instance of it is (see
[primordials' glossary](../packages/primordials/docs/glossary.md)).

### Sealed box

`Sealed<T>`: what a [sealer](#sealer)'s `seal` returns, holding a `T`, a frozen object with no
own properties, held by a value in its slot, the registered `sealed` key,
which `sealInto` makes impossible to write, redefine or delete. Only the
sealer that made it opens it: not a Proxy of it, a forged look-alike, another
copy's sealer, or a box built through its `constructor`.

## Words with several meanings

### Cause

A panic's cause (`panic.cause`) is the typed data behind it, preferably an
issue, as in workflow's panics, whose cause is a `workflow/Todo` or
`workflow/Invariant` issue holding a `TodoInfo` or `InvariantInfo` as its
value. An issue's cause is the issue
that led to it, kept in its value; a lifetime's cause `C` is why it ends, the
value `end` takes.

### Cleanup

Three packages give the word a different shape, each releasing what work
acquired as it ends. Effect's is the `CancellationFn` an `Async` step returns, called when its
fiber is canceled; lifetime's `Cleanup<C>` is a function its teardown runs
with the cause; job's `Cleanup` is a job's stack (`defer`, `use`, `adopt`),
disposed once its run settles.

### Guard

Most packages mean a type guard, a predicate that narrows: enum's `isSome`,
schema's `is`. Job's `Guard` is a conditional
need's condition, as data, and a breaker's `guard` is a recovery wrapped in
the breaker.
