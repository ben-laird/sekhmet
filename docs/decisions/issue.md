# Issue design

> The decision record for `@sekhmet/issue`, kept as project history. The user
> docs are the package's [README](../../packages/issue/README.md) and its
> [`docs/`](../../packages/issue/docs/) pages, and the API reference is on
> [JSR](https://jsr.io/@sekhmet/issue/doc).

Status: **Accepted** (2026-12-01, released as 0.5.0); revised by
[#164](https://github.com/ben-laird/sekhmet/issues/164) (2026-12-03): an issue
is a plain description with no state, and `Recovery` moved to
`@sekhmet/breaker` (decisions
[25](#25-an-issue-has-no-state-owner-2026-12-02) and
[26](#26-recovery-moves-to-sekhmetbreaker-owner-2026-12-03)); step 4 of #164
recognizes an issue by its shape
([27](#27-an-issue-is-recognized-by-its-shape-owner-2026-12-03)) and makes
one a panic with `raiseToPanic`
([28](#28-raisetopanic-makes-an-issue-a-panic-named-after-its-code-owner-2026-12-03)). The first implementation was on the
`feat/issue` branch ([#106](https://github.com/ben-laird/sekhmet/pull/106));
it was brought up to date with main on `feat/issue-v2` (2026-11-29; see
[Ported to main's protocols](#ported-to-mains-protocols-2026-11-29)), for
review.
[#93](https://github.com/ben-laird/sekhmet/issues/93) is the tracker; this
file is the source of truth for the decisions.

`@sekhmet/issue` is a batteries-included answer to "what goes inside a
panic?", and inside an `Err`: issues that describe a problem. Until #164 it
also held typed recoveries that handled them. It was inspired by Erika Florist's
[What's in a good error](https://erika.florist/articles/gooderrors/)
(Astro's error system).

The decisions are numbered in the order they were made. Later ones refine or
replace earlier ones; where they do, the earlier text stays, marked
_superseded_ with a link to its successor.

## Decisions (owner, 2026-11-20)

The design grew from the owner's `playground/start.test.ts` sketch, whose
semantics the package keeps exactly. Simple constructs build complex ones
through generics of generics, which is Sekhmet's philosophy.

### 1. An issue is one occurrence, with a state that switches in place

_Superseded by [25](#25-an-issue-has-no-state-owner-2026-12-02) (2026-12-02, #164)._

`Issue<T, R>` has a permanent `code`, a `message`, an optional `hint` and
`docs` link (plain optional fields, not `Option`s), and a state:
`Unhandled(value: T)` or `Handled(residue: R)`. Handling switches the state in
place and never back. The value is the typed facts about the problem; the
residue is what handling yields.

### 2. Issue is invariant

_Superseded by [25](#25-an-issue-has-no-state-owner-2026-12-02) (2026-12-02, #164)._

`Issue<in out T, in out R>` is invariant because it changes in place: a
widened view could otherwise write the wrong residue
([#98](https://github.com/ben-laird/sekhmet/issues/98)). A `@ts-expect-error`
test keeps it so.

_Limited by [19](#19-the-main-classes-leave-a-method-bivariance-gap): a
structural view of the main class can still widen `R`._

### 3. A cause is part of `T`, not a field

An issue caused by another holds it in its value, as in
`Issue<{ readonly cause: Issue<Path> }>` (written with a residue type,
`Issue<{ cause: Issue<Path, Config> }, Config>`, before
[25](#25-an-issue-has-no-state-owner-2026-12-02)). `wrap` builds that shape and `render` follows it.

### 4. A recovery is a typed repair

_Superseded by [26](#26-recovery-moves-to-sekhmetbreaker-owner-2026-12-03) (2026-12-03, #164)._

`Recovery<T, R, E>` is a `Struct` wrapping `(value: T) => Vow<Result<R, E>>`,
built with `new Recovery(fn)`. It can be sync or async; a sync one returns an
already-resolved vow. Its type decides which issues it fits, so it never
needs to decline at runtime. There is no `recovery()` helper: the owner
removed it on purpose.

_Refined by 18: the vow now carries an `Outcome<R, E, unknown>` (since #311,
an `Outcome<Result<R, E>>`; [panic decision 8](panic.md#8-outcome-has-two-variants-okt-and-panickedp-311))._

### 5. Attempt: how an attempt ended

_Superseded by [25](#25-an-issue-has-no-state-owner-2026-12-02) (2026-12-02, #164)._

`Attempt<out R, out E>` is `AlreadyHandled(residue) | Handled(residue) |
Failed(error)`. `issue.attempt(recovery)` returns `Vow<Attempt<R, E>>`. When
the recovery settles, the state is read again: if the issue is already
handled, the result is `AlreadyHandled(thatResidue)` whatever this attempt's
own result was; otherwise `Ok` switches the issue and gives `Handled`, and
`Err` gives `Failed`. Between concurrent attempts, the first to finish wins.

_Refined by 18: a fourth variant, `Panicked(payload)`._

### 6. `orElse` drops the first error

_Moved by [26](#26-recovery-moves-to-sekhmetbreaker-owner-2026-12-03) (2026-12-03, #164): it now governs `@sekhmet/breaker/recovery`; what it says of attempts and issues is superseded by [25](#25-an-issue-has-no-state-owner-2026-12-02)._

`orElse(self, next)` tries `next` when `self` fails, and drops `self`'s error,
like Rust's `Result::or_else`. `firstOf` behaves as `orElse` folded over
its list, and `retry` keeps the last error the same way. Both run their
recoveries in one loop of their own (decision 16) rather than nesting
`orElse`.

_Renamed by [21](#21-or-takes-a-recovery-orelse-builds-one-from-the-error):
this combinator is now `or`, and `orElse` builds the next from the error._

_Refined by [20](#20-orelse-and-firstof-take-the-wider-residue-without-a-union):
the composite takes the wider residue._

### 7. Severity is not on the issue

Whether to panic, log or fail is a property of the place that treats the
issue.

### 8. Three main/mini features, no root export

_Superseded by [25](#25-an-issue-has-no-state-owner-2026-12-02) (2026-12-02, #164)._

`issue`, `recovery` and `attempt` each have a generated main (method
chaining) and a mini barrel. There is no root `.` export, because names like
`map` clash across features, as in `@sekhmet/enum`.

_Extended by [17](#17-issue-predicates-are-booleans-narrow-the-state-snapshot):
`IssueState` is now a fourth feature, `state`._

## Decisions taken while building v1 (2026-11-20, for review)

These weren't settled by the issue; each is open to the owner's review.

### 9. `firstOf` takes a non-empty list

_Moved by [26](#26-recovery-moves-to-sekhmetbreaker-owner-2026-12-03) (2026-12-03, #164): it now governs `@sekhmet/breaker/recovery`; what it says of attempts and issues is superseded by [25](#25-an-issue-has-no-state-owner-2026-12-02)._

`firstOf(recoveries)` takes `readonly [Recovery<T, R, E>, ...Recovery<T, R,
E>[]]`, so `firstOf([])` doesn't type-check: with nothing to try there is no
error to fail with. The alternatives were an `Option<E>` error (`None` for an
empty list) or a dedicated "nothing tried" error, both of which would burden
every non-empty call with a case it can't hit.

### 10. `fromPromise` mirrors vow's contract

_Moved by [26](#26-recovery-moves-to-sekhmetbreaker-owner-2026-12-03) (2026-12-03, #164): it now governs `@sekhmet/breaker/recovery`; what it says of attempts and issues is superseded by [25](#25-an-issue-has-no-state-owner-2026-12-02)._

`fromPromise({ repair, panics })` takes a `(value: T) => Promise<R>` and
gives `Recovery<T, R, unknown>`: fulfillment is `Ok(residue)`, and a rejection
is `Err(reason)` typed `unknown`, as `@sekhmet/vow`'s `fromPromise` does (it
is built on it). The rejection is always handled, and a dependent that
throws is reported to the panic runtime's hook. A synchronous throw from
`repair` is a bug and propagates.

_Refined by [18](#18-a-panic-in-an-async-repair-goes-to-the-panic-hook-and-settles-as-panicked):
a `Panic` rejection is reported, and settles as `Panicked`, not as an `Err`._

_Ported 2026-11-29: vow's `fromPromise` is retired (#114), so the recovery
is no longer built on it; the contract above is unchanged (see
[Ported to main's protocols](#ported-to-mains-protocols-2026-11-29))._

### 11. `retry`'s `times` counts retries

_Moved by [26](#26-recovery-moves-to-sekhmetbreaker-owner-2026-12-03) (2026-12-03, #164): it now governs `@sekhmet/breaker/recovery`; what it says of attempts and issues is superseded by [25](#25-an-issue-has-no-state-owner-2026-12-02)._

`retry(self, { times })` runs `self` at most `times + 1` times: `times` is
how many more runs follow a failure, so `times: 0` is `self`. It keeps the
last error. A `times` that isn't a non-negative integer panics
(`InvalidRetryTimes`; `breaker/InvalidRetryTimes` since breaker's decision
21) when the recovery is built.

### 12. `wrap` always starts unhandled

_Superseded by [25](#25-an-issue-has-no-state-owner-2026-12-02) (2026-12-02, #164)._

`wrap(self, wording)` returns a new, unhandled issue whose value is
`Wrapped<T, R>` (`{ readonly cause: Issue<T, R> }`), whatever the state of
its cause. Handling one never handles the other.

### 13. `render` stops at a handled issue and at a repeat

_Superseded by [25](#25-an-issue-has-no-state-owner-2026-12-02) (2026-12-02, #164)._

A handled issue no longer holds its value, so `render` can't follow its
cause, and the chain stops there. The chain also stops at an issue already
printed, so a cycle prints each issue once. Handled issues are marked
`(handled)` after their code.

### 14. Unwrapping panics through `@sekhmet/panic`

_Superseded by [25](#25-an-issue-has-no-state-owner-2026-12-02) (2026-12-02, #164): the API it names is removed._

A failing `expectResidue`/`unwrapResidue` and an attempt's `expect`,
`unwrap`, `expectFailed` and `unwrapFailed` throw a `Panic` (via `panic()`)
with the issue or attempt as its cause, and the messages follow Option's and
Result's (`"Issue unwrap failed!"`, `"Attempt unwrap failed!"`). Option and
Result throw a plain `Error`; a `Panic` is an `Error`, so `assertThrows(…,
Error, …)` holds for both.

### 15. Attempt's `inspect` and `inspectErr` return the attempt

_Superseded by [25](#25-an-issue-has-no-state-owner-2026-12-02) (2026-12-02, #164): the API it names is removed._

As Option's `inspect` and Issue's do, rather than `void` as Result's do, so
they chain in main.

### 16. `firstOf` and `retry` loop instead of nesting

_Moved by [26](#26-recovery-moves-to-sekhmetbreaker-owner-2026-12-03) (2026-12-03, #164): it now governs `@sekhmet/breaker/recovery`; what it says of attempts and issues is superseded by [25](#25-an-issue-has-no-state-owner-2026-12-02)._

Built as nested `orElse`/`andThen` vows, `retry(…, { times: 1000 })` and a
`firstOf` list of about 10k overflowed the stack, since each sync run nested
another vow (found in review, 2026-11-20). Both now run through one loop:
it carries on while each run's vow is already resolved, and subscribes only
to a pending one, resuming the loop when it settles. A sync run still
settles at once, and neither a long sync nor a long async run nests the
stack.

### 17. Issue predicates are booleans; narrow the state snapshot

_Superseded by [25](#25-an-issue-has-no-state-owner-2026-12-02) (2026-12-02, #164)._

2026-11-20. `isUnhandled`, `isHandled` and their `…And` forms on an `Issue`
return a plain `boolean`, not a type guard. Handling replaces the issue's
state in place, and TypeScript keeps a narrowing on a `const` across
`await`s and calls, so a guard on the issue would go stale once an attempt
switched it in between. Invariance in `R` also rules out a guard such as
`self is Issue<T, never>`.

A state read with `state()` is an immutable snapshot (handling assigns a new
`IssueState`, never mutates one), so narrowing it is sound. `IssueState` and
`IssueStateVariants` moved to their own main/mini feature, `state`
(`@sekhmet/issue/state`), whose `isUnhandled` and `isHandled` are type
guards in the shape of `isSome`/`isOk` and Attempt's predicates
(`self is Enum<Isolate<IssueStateVariants<T, R>, "Unhandled">> &
IssueState<T, R>`). They narrow the variant only: the type parameters stay,
since a state is invariant. Its `isUnhandledAnd` and `isHandledAnd` are
guards of the same type: they narrow the variant, and take a plain boolean
predicate, since a type-guard predicate couldn't narrow an invariant
parameter (owner's choice, 2026-11-21; the first cut returned a plain
`boolean`). A separate feature keeps the names, which clash with Issue's
predicates. The main `Issue.state()` returns the main `IssueState`, so
`notFound.state().isUnhandled()` narrows. Pre-1.0, the move is clean: the
`issue` feature no longer exports `IssueState`.

Refined 2026-11-21 (the owner's call, #104): a guard's false branch
removes the guarded type, so an `…And` guard collapsed an already-narrowed
state to `never` when its predicate failed, though it was still a live
`Unhandled` state. IssueState's and Attempt's `…And` forms are now
overloaded: on a value already narrowed to their variant they return a
plain `boolean`, keeping it in both branches; on any other value they
narrow as before. gen-main learned to take such a narrowed receiver as a
method's `this` parameter and to keep overloaded guards. `@sekhmet/enum`'s
`…And` forms have the same hole, tracked in #104.

### 18. A panic in an async repair goes to the panic hook, and settles as `Panicked`

_Moved by [26](#26-recovery-moves-to-sekhmetbreaker-owner-2026-12-03) (2026-12-03, #164): it now governs `@sekhmet/breaker/recovery`; what it says of attempts and issues is superseded by [25](#25-an-issue-has-no-state-owner-2026-12-02)._

2026-11-21, the owner's call. `fromPromise` carried every rejection as
`Err(reason)`, so a `Panic` thrown in an async repair was an ordinary
failure that `orElse` and `firstOf` moved past. Now a rejection whose reason
is a `Panic` (`instanceof Panic`) unwinds to a `panics.catchUnwind`
boundary around the `then` callback, the top of the async task, as vow's
`fromPromise` treats a throwing dependent there; the hook reports it,
unless this runtime already did. Every other rejection stays `Err`.

Reversed 2026-11-21, the owner's call: after reporting, the recovery's vow
settles with the boundary's `Panicked(payload)`. _First cut: the vow stayed
pending for good, like a panicked task that never returns. Reversed because
a vow that never settles means no answer has come, not an error state, and
because `@sekhmet/machine` settles a send whose handler panics as
`Panicked`, reporting it once._ So:

- A recovery's vow carries `Outcome<R, E, unknown>` (`Ok | Err | Panicked`,
  what a panic boundary returns) instead of `Result<R, E>`: `Recovery<T, R,
  E>` wraps `(value: T) => Vow<Outcome<R, E, unknown>>`, and `run` returns
  that vow. (Since #311, `Outcome` has two variants and the vow carries an
  `Outcome<Result<R, E>>`, with `Recovery` now in breaker; [panic decision 8](panic.md#8-outcome-has-two-variants-okt-and-panickedp-311).)
  `succeed`, `fail` and `sync` (which still takes a
  `Result`-returning repair) give `Ok` and `Err`; only `fromPromise` gives
  `Panicked`. A throw from a callback (a repair, or a step, builder, test or
  mapping a combinator runs) is still a bug that no outcome carries: in a
  sync chain it propagates to whoever ran the recovery; in an async chain it
  runs inside a vow dependent, reaches the panic hook wrapped in an
  `AggregateError`, and that attempt never settles. Whether to change that
  is an open question for the owner. _(Since #125 the throw reaches the hook
  unchanged, reported once; the attempt still never settles, tracked in
  [#127](https://github.com/ben-laird/sekhmet/issues/127). Since 2026-11-30 a
  throw that is no `Panic` reaches it as the `cause` of one,
  [panic's decision 1](panic.md#1-foreign-throws-are-wrapped-at-the-boundary-164).)_
- `or`, `orElse`, `firstOf` and `retry` stop at `Panicked`: no fallback and
  no further runs, and they settle with it. `when`, `map`, `mapErr`,
  `andThen` and the inspectors pass it through. `andThen`'s step returns a
  vow of an `Outcome`, as a recovery does.
- `Attempt` gains a fourth variant, `Panicked(payload)`, with `isPanicked`,
  `isPanickedAnd` (the overload pair of 17) and `panicked()`. `isResolved`
  stays true only for `AlreadyHandled` and `Handled`. `map` and `mapErr`
  leave it alone. Every unwrap resumes it (throws the payload again), as
  `Outcome`'s do, and so does `toResult`, which has no room for it; the new
  `toOutcome` keeps it.
- `attempt` settles a `Panicked` outcome as `Panicked(payload)`, without
  handling the issue, and reports it even if another attempt handled the
  issue meanwhile: a bug is never hidden behind `AlreadyHandled`.
- `recoverWith` settles as `Outcome<R, Issue<T, R>, unknown>`: the panic
  resurfaces as `Panicked` rather than being swallowed into an `Err`. Its
  input stays a `Result`. So when the panicking attempt raced one that
  handled the issue, `recoverWith` still gives `Panicked`, with no residue,
  even though the issue holds one.

The panic is reported exactly once, as before. Nothing rejects, so no
unhandled rejection follows, unless the hook itself throws (see
`@sekhmet/vow`'s `fromPromise`): the boundary then throws
`Panic (panic/HookFailure)` (`Panic (PanicHook)` before #164) out of the `then` callback, by design. A `fromPromise`
built directly on vow's would have turned the rejection into an `Err`
first, so the recovery builds its vow itself, with the same boundaries.

_Ported 2026-11-29: the boundary is now one `panics.catchUnwind` around the
promise, so the hook-throws case follows `catchUnwind`'s async double-fault
contract (the vow settles `Panicked`, then `Panic (PanicHook)`, named
`Panic (panic/HookFailure)` since #164, escapes as an unhandled rejection). See
[Ported to main's protocols](#ported-to-mains-protocols-2026-11-29)._

### 19. The main classes leave a method-bivariance gap

_Superseded by [25](#25-an-issue-has-no-state-owner-2026-12-02) (2026-12-02, #164)._

2026-11-21. Mini `Issue<in out T, in out R>` is invariant, and so is the
generated main class, but TypeScript checks a method's parameters
bivariantly. A structural type with a wider residue, such as
`{ handle(residue: unknown): unknown }`, therefore accepts a main
`Issue<T, Config>`, and `view.handle("not a config")` type-checks, then
leaves the issue holding a string as its `Config`. The variance annotation
can't close it, since it governs only instantiations of the class itself.
The fix belongs in gen-main (emitting writers in a form checked
contravariantly), not in this package, and is tracked under
[#98](https://github.com/ben-laird/sekhmet/issues/98). Until then the docs
say to pass the class, not a structural view, and the mini free functions,
which take the class, have no such gap.

_Accepted by the owner, 2026-11-21: TypeScript makes this trade for every
writable type (`Map.set`, arrays), so no gen-main fix is planned and the gap
is documented. The mini functions do have a gap: a `Struct` view whose
`state` is widened to a plain, covariant `Enum` fits an `Issue` of the wider
residue, with no method in it (found 2026-11-30). The rest of #98 closed
with enum's slots ([enum
4](enum.md#4-enums-are-immutable-slots-change-98))._

### 20. `orElse` and `firstOf` take the wider residue, without a union

_Moved by [26](#26-recovery-moves-to-sekhmetbreaker-owner-2026-12-03) (2026-12-03, #164): it now governs `@sekhmet/breaker/recovery`; what it says of attempts and issues is superseded by [25](#25-an-issue-has-no-state-owner-2026-12-02)._

2026-11-21, the owner's call. A recovery is covariant in its residue, so the
composite's residue is the wider of its parts', never `R | S`: a union of
residues couldn't be untangled again. Mini `orElse` and `firstOf` already
inferred it (`orElse(fail("x"), useDefault)` is a `Config` recovery, and
`number` with `Config` is a type error), but the main `orElse` method fixed
`R` from its class, so `fail("x").orElse(useDefault)` needed the `fail`
annotated. Mini `orElse` now takes `self: Recovery<T, R, unknown>`, since
`self`'s error is dropped anyway, and gen-main emits that receiver as a
`this` parameter (as for enum's receiver-constrained methods, #76):
`orElse<T, R, F>(this: Recovery<T, R, unknown>, next: mini.Recovery<T, R,
F>): Recovery<T, R, F>`. Both orders now infer, with no annotation.
`firstOf` needed no change: its tuple already infers the widest residue,
and rejects unrelated ones. (`orElse` here is today's `or`; see 21.)

### 21. `or` takes a recovery, `orElse` builds one from the error

_Moved by [26](#26-recovery-moves-to-sekhmetbreaker-owner-2026-12-03) (2026-12-03, #164): it now governs `@sekhmet/breaker/recovery`; what it says of attempts and issues is superseded by [25](#25-an-issue-has-no-state-owner-2026-12-02)._

2026-11-21, the owner's call. Recovery follows Rust's and `@sekhmet/enum`'s
`or`/`orElse` convention: `or` takes the next value itself, and `orElse`
produces it lazily from what failed. So the eager combinator of 6 and 20 is
renamed `or(self, next: Recovery<T, R, F>)`, with its typing unchanged
(pre-1.0, no alias), and a new `orElse(self, next: (error: E) =>
Recovery<T, R, F>)` builds the next recovery from `self`'s error, as
`Result.orElse` does. It passes the error only, not the value: the built
recovery already receives the value when it runs, and choosing by value is
`when`'s job.

`orElse` widens the residue the same way, with no union, in mini and main.
Its receiver passes distinct type parameters (`Recovery<T, R, E>`, since
`E` feeds the callback), which gen-main would make the class's, fixing `R`.
So gen-main gained a per-feature `constrained` list that forces the
`this`-parameter form, and recovery lists `orElse`:
`orElse<T, R, E, F>(this: Recovery<T, R, E>, next: (error: E) =>
mini.Recovery<T, R, F>): Recovery<T, R, F>`. `firstOf` stays an eager list.

### 22. Enum accessors are named after their variant (owner decided, 2026-11-30)

_Superseded by [25](#25-an-issue-has-no-state-owner-2026-12-02) (2026-12-02, #164): the API it names is removed._

An enum's accessor is the camelCase of the variant it reads, as
`Result`'s `ok` and `err` are (the patterns skill, "Every enum is structured like
`Option` and `Result`", #110). `IssueState`'s `value` and `residue` become
`unhandled` and `handled`, and `Attempt`'s `error` becomes `failed`, with no
aliases (pre-1.0). The unwraps keep their forms (`expectResidue`,
`unwrapValue`, …), and `Attempt`'s `residue`, which reads either handled
variant, stays. `Issue`'s own `value` and `residue` are not an enum's
accessors and stay too. _The unwraps' names were superseded by
[23](#23-enum-unwraps-and-transforms-are-named-after-their-variant-owner-decided-2026-11-30)
the same day, and `Issue`'s own names by
[24](#24-issue-reads-the-same-as-issuestate-owner-decided-2026-11-30)._

### 23. Enum unwraps and transforms are named after their variant (owner decided, 2026-11-30)

_Superseded by [25](#25-an-issue-has-no-state-owner-2026-12-02) (2026-12-02, #164): the API it names is removed._

The variant-name rule now covers predicates, unwraps and transforms too
(the patterns skill, "A variant has one name", #110), with no aliases (pre-1.0):

- **`IssueState`'s unwraps:** `expectResidue`, `unwrapResidue`,
  `residueOr` and `residueOrElse` become `expectHandled`, `unwrapHandled`,
  `handledOr` and `handledOrElse`; `expectValue`, `unwrapValue`, `valueOr`
  and `valueOrElse` become `expectUnhandled`, `unwrapUnhandled`,
  `unhandledOr` and `unhandledOrElse`.
- **`Attempt`'s transforms:** `mapErr` and `inspectErr` become `mapFailed`
  and `inspectFailed`, since the variant is `Failed`, not `Err`. Its bare
  `map`, `inspect`, `expect` and `unwrap` read the residue of either handled
  variant, as `Option`'s read `Some`, and stay bare.
- **`Attempt` gains `alreadyHandled()` and `handled()`,** each `Some` of
  its own variant's residue, so every variant that holds a value has its
  accessor.
- **`Attempt`'s `residue()` stays.** It reads either handled variant's
  residue, the accessor that pairs with `isResolved`/`isResolvedAnd` and
  with the bare unwraps, and it is what a caller that doesn't care which
  attempt handled the issue reads (the root `tests/` and the compat-smoke
  probe do). `alreadyHandled` and `handled` are for the caller that does.
- **`Issue` keeps its own names** (`value`, `residue`, `expectResidue`,
  `unwrapValue`, `residueOr`, …), as decision 22 kept its accessors: an
  issue is a `Struct` whose state switches in place, not an enum. _Superseded
  by [24](#24-issue-reads-the-same-as-issuestate-owner-decided-2026-11-30)
  the same day._

### 24. `Issue` reads the same as `IssueState` (owner decided, 2026-11-30)

_Superseded by [25](#25-an-issue-has-no-state-owner-2026-12-02) (2026-12-02, #164)._

`Issue` is not an enum, but its readers and unwraps mirror its state's, and
two names for one reading made the pair harder to learn. So `Issue` takes
`IssueState`'s variant names, with no aliases (pre-1.0):

- **Accessors:** `value` and `residue` become `unhandled` and `handled`.
- **Unwraps:** `expectResidue`, `unwrapResidue`, `residueOr` and
  `residueOrElse` become `expectHandled`, `unwrapHandled`, `handledOr` and
  `handledOrElse`; `expectValue`, `unwrapValue`, `valueOr` and
  `valueOrElse` become `expectUnhandled`, `unwrapUnhandled`, `unhandledOr`
  and `unhandledOrElse`.
- **Transforms:** `inspectResidue` becomes `inspectHandled`, and the bare
  `inspect`, which looks at the value while unhandled, becomes
  `inspectUnhandled`. An issue has no primary variant whose transforms stay
  bare, as `Option`'s `Some` does, so both sides take their variant's name.
  _The owner settled `inspect`'s name on #231, 2026-11-30._
- **Unchanged:** the `value` field of `issue({ value, … })`, which names
  what the issue is built from rather than reading a variant, and
  `handle(issue, residue)`, an operation. `Attempt`'s `residue()` stays: it
  spans both handled variants (the patterns skill, "A helper may span variants").

## Descriptive only (owner, 2026-12-02 and 2026-12-03, #164)

[#164](https://github.com/ben-laird/sekhmet/issues/164) splits the package's
two jobs: describing problems, and recovering from them. Its recovery half
kept it from describing panics, because an issue was a value you recover
from and a panic is not. These two decisions supersede most of the ones
above; each superseded one is marked where it stands, and each that
moved with `Recovery` to breaker is marked as moved.

### 25. An issue has no state (owner, 2026-12-02)

`Issue<out T>` is a plain, immutable description: a permanent `code`, a
`message`, an optional `hint` and `docs`, and its value `T`, which `value()`
returns directly (not an `Option`). It is covariant, since nothing writes
through it, which closes #98's structural-view gap. A cause stays in the
value (decision 3), and `render` follows it with nothing to stop at but a
repeat.

Removed outright (pre-1.0, no aliases): the `state` feature (`IssueState`),
the `attempt` feature (`Attempt`), and every issue function that read or
switched the state: `state`, `unhandled`, `handled`, the predicates,
`attempt`, `handle`, `recoverWith`, `toResult`, `inspectUnhandled`,
`inspectHandled` and the unwraps. A repair returns its own result (a
`Recovery` settles an `Outcome` from `run(value)`), and a repair shared by
several callers uses `@sekhmet/dispatch`'s `DispatchController`: the first to
finish wins, and the others are told.

- **Why:** nothing needed the in-place switch. A slot holding the state
  (`proto/164-recoverable-slot`) worked, but no caller used the sharing, and
  it couldn't tell a losing repair that it lost.
- **Effect:** the package depends on `@sekhmet/primordials` alone (for
  `Struct`), so it sits below enum and can describe any package's panics.
- **Kept:** `issue`, the wording accessors, `wrap` (its value is
  `Wrapped<T>`) and `render`, in one main/mini feature, `issue`, with no
  root export.

### 26. `Recovery` moves to `@sekhmet/breaker` (owner, 2026-12-03)

The `recovery` feature moves, unchanged, to `@sekhmet/breaker/recovery` and
`…/recovery/mini`: breaker is its only package user, and `Recovery`
overlaps `@sekhmet/effect`'s `Effect`, which will cover it after
[#249](https://github.com/ben-laird/sekhmet/issues/249). Breaker's
[decision 20](breaker.md#20-breaker-hosts-recovery-until-effect-covers-it-owner-decided-2026-12-03)
has the reasons. Ruled out: a new `@sekhmet/recovery` package (a name we
would likely retire), and leaving it here until #249 (issue would keep
depending on enum and vow).

## Issues inside Sekhmet's panics (owner, 2026-12-03, #164)

Step 4 of [#164](https://github.com/ben-laird/sekhmet/issues/164) makes an
issue the cause of Sekhmet's own panics, one package at a time. Issue goes
first, with what the others need from it.

### 27. An issue is recognized by its shape (owner, 2026-12-03)

`render` follows a cause that has an issue's shape, not one that is
`instanceof Issue`, and `isIssue(value)` is the public check for that shape.
The shape: a struct (its params under primordials' shared struct key,
`Symbol.for("@sekhmet/struct@1")`) whose params hold a string `code` and
`message`, a `value` field, and a `hint` and `docs` that are strings when
present. That is the layout of issue 0.6.0 and later: an issue from 0.5.0
or earlier held `{ code, message, hint?, docs?, state }`, with no `value`,
and is not recognized.

**Each use reads once.** Every reader goes through one internal function
that reads each field once, inside a `try`/`catch`, into a new plain object,
and then works only from that snapshot; a read that throws means it isn't an
issue. So `render` (the issue it is given and each cause), `raiseToPanic`
and `readIssue` each read a value once, and a getter or Proxy can't answer
one way and then another within one call. `isIssue` reads once too, but
returns only a boolean, so its answer holds for that read alone: a value
can pass it and then read differently. That is why `readIssue` is public.

- **`readIssue(value: unknown): Issue<unknown> | undefined`** is the total
  snapshot reader for code that holds a value it didn't build. It returns a
  new issue of this copy holding what was read (the value itself is shared,
  not copied), or `undefined`, and never throws. The guards that recognize
  a panic by its cause issue's code, in later pieces of step 4, will read
  `code(readIssue(cause))`. Panic's `defaultPanicHook` will call
  `render(cause)` behind `isIssue`, since `render` reads once by itself and
  never throws, so it needs no snapshot. Chosen over a
  `codeOf(value): string | undefined`: one reader that hands back an issue
  serves any field through the accessors already there, where `codeOf`
  would need a twin for every other field.
- **`render` is total:** it never throws and always ends. An issue it can't
  read at all (typed as one, but its struct lies or throws) renders as
  `<an issue that couldn't be read>`. A cause it can't read ends the chain.
  After 100 causes (`MAX_CAUSES`) it prints `…` and stops, since a `cause`
  getter can hand out a new issue on every read, which the repeat check
  can't catch. Its repeat check stops at an issue already printed, or at
  one that prints the same and holds the very same value object: a
  snapshot shares its original's value, so `render(readIssue(x))` on a
  cycle back to `x` prints each issue once, as `render(x)` does. No new API
  was needed.
- **`raiseToPanic` always throws a `Panic`:** given an issue it can't read,
  the panic has no name, the caller's message or one saying so, and the
  value as its cause. It reads the caller's `message` once too, and one it
  can't read counts as absent.

- **Why:** `instanceof` knows only its own copy's class. Once Sekhmet's
  packages panic with issue causes, an app that loads two copies of issue
  (through two versions of a dependent) holds issues from both, and a report
  or a guard in one must read the other's. The struct key is shared across
  copies (primordials ≥0.1.1), so the params can be read.
- **Why the shape, not just the key:** enums, vows and effects store their
  params under the same key; an enum's are `{ variant }`.
- **Used by:** `render` now. In later pieces of step 4, panic's
  `defaultPanicHook` will render an issue cause with it, and the guards
  that recognize a panic by its cause issue's code (workflow's `is…Panic`,
  `isPanicHookFailure`, lifetime's `isSetupTeardownPanic`) will read it.
  _(Those guards are now info accessors that hand out the issue's value as
  an `Option`, [panic decision 9](panic.md#9-a-panic-is-read-through-an-info-accessor-that-hands-out-a-main-option-346), 2026-12-13, #346.)_
- **Accepted cost:** an object built by hand with that shape is an issue.
  The key is public, so nothing stops it; issues are descriptions, so
  nothing depends on one being genuine.
- **Main:** `isIssue` is re-exported unchanged, and narrows to the mini
  `Issue`, since a match from another copy is no instance of either class;
  `Issue.fromMini` views it as main. Main's `readIssue` returns a main
  `Issue` (or `undefined`): gen-main converts a returned union of one wrap
  target and `undefined` (owner, 2026-12-03), so a snapshot's methods are
  there to call.

### 28. `raiseToPanic` makes an issue a panic, named after its code (owner, 2026-12-03)

`raiseToPanic(issue, { message? })` throws a `Panic` whose name is the issue's
code (it reads `Panic (config/NotFound)`, or just `Panic` for an empty
code), whose message is the issue's
unless the caller gives one, and whose cause is the issue itself. It returns
`never`. In main it is a method, `issue.raiseToPanic({ message? })`.

- **Why in issue, not primordials:** primordials sits below issue and can't
  import `Issue`, so a `panic` overload taking an issue would have to
  recognize one by shape and couldn't type it. Issue already depends on
  primordials, which holds `Panic`, so the helper adds no dependency.
- **Why the name from the code:** a report leads with the panic's name, and
  the code is the issue's permanent name, so a reader (or a log search)
  sees the same name in both.
- **Why the message can be overridden:** a panic's message can say what the
  caller expected while the issue says what went wrong; enum's `expect`
  keeps its caller's message and passes the issue as the cause.
- **The name (owner, 2026-12-03):** `raiseToPanic`, over the working name
  `panicWith`, which read as though the issue panicked with something once
  it became a method (`issue.panicWith()`). An issue is raised to a panic:
  the description becomes the throw.
- **Shape of the call:** the issue is the receiver, as in `wrap(issue,
  wording)`, so it is first, and the rest is one options object
  (the patterns skill, "Parameters: one object, except the receiver").
- **`toPanic` (owner, 2026-12-04, #164's wave-2 review):** `toPanic(issue,
  { message? })` returns the `Panic` without throwing it, exactly the one
  `raiseToPanic` throws (the same name, message and cause, from the same
  single read of the issue and the options), and `raiseToPanic` is
  `throw toPanic(…)`. In main it is a method, `issue.toPanic({ message? })`.
  It takes the same `RaiseToPanicOptions`.
  - **Why:** some panics are handed on rather than thrown: a rejection, a
    payload settled as `Panicked`, or the errors an aggregate collects. Those
    callers built the `Panic` by hand, repeating the naming rule; now one
    function holds it.
  - **Total:** it never throws, as `raiseToPanic` throws nothing but its
    panic: an issue or message it can't read words the panic as before.

## Ported to main's protocols (2026-11-29)

`feat/issue` branched before main's panic protocol (#114, #116), the main
`Vow` (#111), vow's report-once change (#125) and the rule that a package's
main hands out main values (#109). The port to them changed no decision
above; it changed how they are built:

- **`fromPromise` runs under one boundary.** `panics` is typed with
  `@sekhmet/panic/mini`'s `PanicBoundary`, not a whole `PanicRuntime`.
  `repair(value)` is still called outside any boundary, so a synchronous
  throw propagates (decision 10). The promise is then settled under
  `panics.catchUnwind`, with the expected failure classified at the edge:
  fulfillment is a `Result`'s `Ok`, a rejection that isn't a `Panic` its
  `Err`, and a `Panic` is rethrown so the boundary reports it and settles
  `Panicked` (decision 18). `fromCaught` flattens that into the recovery's
  `Outcome<R, unknown, unknown>` (since #311, nothing is flattened: the
  boundary's `Outcome<Result<R, unknown>>` is the recovery's). The vow
  resolves inside the boundary, so a
  throwing dependent is still reported to its hook.
- **A throw in an async chain reaches the hook unchanged.** Since #125 a
  vow rethrows a single dependent's throw as it is, so the hook sees the
  callback's own error, once, not an `AggregateError`. _(Since 2026-11-30, as
  the `cause` of a `Panic` when it is none:
  [panic's decision 1](panic.md#1-foreign-throws-are-wrapped-at-the-boundary-164).)_
  The attempt still
  never settles; that hole is
  [#127](https://github.com/ben-laird/sekhmet/issues/127).
- **The generated mains hand out main values.** `Vow` is a gen-main wrap
  target now (#137), so `issue.attempt`, `recoverWith` and `recovery.run`
  return a main `Vow` of a main `Attempt` or `Outcome` (`recoverWith`'s
  `Err` holds a main `Issue`), read with methods (`.wait()`). Parameters
  stay mini, so a mini vow or recovery is still accepted.
- **`IssueState` is structured like `Option` (#110).** It gains the
  `Unhandled` and `Handled` constructors, the accessors `value` and
  `residue` (an `Option` each; main hands out main ones), and unwraps for
  both sides, under the issue's own names: `expectResidue`,
  `unwrapResidue`, `residueOr` and `residueOrElse` for a `Handled` state,
  and `expectValue`, `unwrapValue`, `valueOr` and `valueOrElse` for an
  `Unhandled` one (`valueOrElse` computes the value from the residue). The
  issue builds its states with the constructors. _Owner, 2026-11-29: a
  state gets value unwraps too, per #110's default._ _The accessors
  `value` and `residue` were renamed `unhandled` and `handled`, 2026-11-30;
  see [22](#22-enum-accessors-are-named-after-their-variant-owner-decided-2026-11-30)._
- **`Issue` gains the same value unwraps,** for consistency with its
  state: `expectValue` and `unwrapValue` panic once the issue is handled
  (handling drops the value), with the issue as the cause and
  `"Issue unwrap failed!"` as `unwrapValue`'s message, as Result uses one
  message for both of its sides.
- **`recoverWith` takes one object, `{ result, recovery }`.** Its first
  parameter is a `Result`, not the issue, so it never becomes a method, and
  the rule that a multi-parameter function takes one object (the patterns skill,
  "Parameters: one object, except the receiver", confirmed 2026-11-16)
  applies. Its semantics are decision 18's, unchanged.

## Later

JSON rendering, restarts ([#94](https://github.com/ben-laird/sekhmet/issues/94)),
and a collection of issues if one is needed. Schema keeps its own `Issues`
([#95](https://github.com/ben-laird/sekhmet/issues/95)).

## Considered and dropped (2026-11-20)

- **The first sketch:** `Issue<K>` wrapping a per-domain `Enum`, with a
  separate wording table, traits, `Recovery<Accepts, T, Leaves>` and a
  catalog. It needed casts, phantom types and too much machinery.
- **The second sketch:** issue definitions (`defineIssue<P, R>`) with wording
  rendered from the payload, and untyped recoveries that took any issue and
  could decline. Recoveries couldn't say what they resolved to, and only a
  definition could resolve its own issues. The owner found it unwieldy.
- **An aggregate issue:** issues managed together form a collection, not an
  issue.

## Prior art

- **The owner's earlier attempts:** red-sandbox `archive/src/issue`
  (`Issue<U, H>` as Handled/Unhandled, the closest ancestor);
  `@red/problem`, `@red/workflow`'s `Panic<T, M>`, `@red/issue`; dv's
  `CliError`, maat's assists, `@sekhmet/schema`'s `SchemaIssue`.
- **Rust:** miette, rustc diagnostics, snafu, error-stack, `Result::or_else`.
- **TypeScript:** Astro's `AstroError`, Effect (`catchTag`), Zod, Valibot and
  ArkType issues, neverthrow.
- **Other languages:** Zig's error codes, Swift's `RecoverableError`, Common
  Lisp's conditions and restarts.
