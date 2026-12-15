# Breaker design

> The decision record for `@sekhmet/breaker`, kept as project history. The
> user docs are the package's [README](../../packages/breaker/README.md).

Status: **Proposed** (2026-11-21). The package is an unpublished prototype
(`"publish": false`) on the `proto/breaker-v3` branch, built on
`proto/machine-v2` and replayed onto main's protocols on 2026-11-29
([decision 15](#15-replayed-onto-mains-protocols-2026-11-29)).
[#103](https://github.com/ben-laird/sekhmet/issues/103) is the tracker; this
file is the source of truth for the decisions. Every choice below is a first
choice made while prototyping, for the owner to accept or replace.

The decisions are numbered in the order they were made. Later ones refine or
replace earlier ones; where they do, the earlier text stays, marked
_superseded_ with a link to its successor.

## Given (owner, 2026-11-21)

- States `Closed(failures)` (now `Closed({ failures, era })`, see
  [decision 10](#10-an-admission-records-its-generation-owner-decided-2026-11-24)),
  `Open(since)` and `HalfOpen(trials)`; events
  `success`, `failure`, `probe`, and `trial` as its own event. _The
  lowercase kinds were superseded by [19](#19-breakerevents-kinds-are-pascalcase-owner-decided-2026-11-30) (2026-11-30): they are
  `Success`, `Failure`, `Probe` and `Trial`._
- The trip rule, the probe rule and the clock are parameters (seams now);
  v1 rules are consecutive failures and a cooldown read from the clock.
- One trial at a time in `HalfOpen`.
- Built on `@sekhmet/machine`: predicates are booleans, `state()` is a
  narrowable snapshot.
- `breaker.guard(recovery)` wraps an `@sekhmet/issue` `Recovery`, with an
  open-state policy that answers `FailedOpen`/`FailedClosed`
  (`@sekhmet/enum/failure-mode`, #101). _`Recovery` is the breaker's own
  since [20](#20-breaker-hosts-recovery-until-effect-covers-it-owner-decided-2026-12-03)
  (2026-12-03)._

## Decisions (prototype, 2026-11-21)

### 1. A guard takes the recovery and its open-state policy

_The residue union is superseded by [decision 9](#9-the-stand-in-has-the-residues-own-type-owner-2026-11-21);
the rest stands._

`breaker.guard({ recovery, whenOpen })` returns a `Recovery<T, R | S,
GuardError<E, C>>` (the main class, so it chains). `whenOpen` is an
`OpenPolicy<S, C>`, `(turnaway) => FailureMode<S, C>`, given per guard
because a stand-in residue belongs to the call; `failClosed` is the v1
default to pass.

- **Alternative:** the policy on the breaker (`new Breaker({ whenOpen })`):
  one policy for every guarded call, but it can't know each call's residue
  type.
- **Alternative:** `guard(recovery)` with an optional policy defaulting to
  `failClosed`; the type of `C` without the argument needs overloads.

### 2. What a guard answers while open

A call the breaker turns away never runs. `whenOpen(turnaway)` decides:

- **`FailedOpen(residue)`:** the guard settles `Ok(residue)`, a stand-in (a
  cache, a default), so the caller goes on without the dependency.
- **`FailedClosed(details)`:** the guard settles `Err(Blocked(details))`.

`GuardError<E, C>` keeps the two failures apart: `Failed(error)` when the
call ran and its recovery failed, `Blocked(details)` when it was turned
away.

- **Alternative for `FailedOpen`:** let the call through to the dependency
  anyway (a "shadow" breaker that only observes). It fits "failed open"
  literally, but defeats the breaker's purpose; it could come later as a
  separate mode.
- **Alternative for the error:** a plain union `E | Blocked<C>`; the enum
  keeps a `match` exhaustive and needs no `instanceof`.

### 3. Only `Recovery` is guarded

Plain async functions are adapted with `@sekhmet/issue`'s `fromPromise` or
`sync` first, so one path handles every outcome, panics included.

- **Alternative:** a `breaker.call(fn)` for `() => PromiseLike<Result>`.

### 4. A result carries how its call got through

_The admission also records its generation since
[decision 10](#10-an-admission-records-its-generation-owner-decided-2026-11-24),
which closes the gap noted below._

`success` and `failure` carry an `Admission`, `"closed"` or `"trial"`. A
call let through while closed can finish after the breaker opened and went
half open; without the admission, its result would be taken for the
trial's. `HalfOpen` refuses a closed-era result (`"not the trial"`), and
`Open` has no handler for one (`Unhandled`), so a straggler never moves the
breaker. `probe` and `trial` carry nothing.

- **Found while building it:** the sketch in `@sekhmet/machine`'s examples
  had this bug; the "a call let through while closed is never taken for the
  trial" test pins the fix.
- **Not covered** (_fixed in decision 10, 2026-11-24_): a straggler from
  an earlier closed era, arriving in a later one, still counts there. An
  era counter in the admission would fix it.
- **Alternative:** `failure` carries the error, so a trip rule could ignore
  some errors. Deferred with the failure-rate window.

### 5. A panic counts as a failure, and passes through

_Extended by
[decision 16](#16-a-report-that-panics-releases-the-trial-owner-decided-2026-11-29):
a panic while the result is being reported (the clock or a rule throwing)
settles the call `Panicked` too, and releases the trial's slot; and by
[decision 17](#17-the-open-state-policy-runs-under-the-panic-boundary-owner-decided-2026-11-29):
an open-state policy that throws settles the turned-away call `Panicked`._

A guarded call whose recovery settles `Panicked` reports a `failure` (so a
panicking trial releases its slot and reopens the breaker), and the guard
settles with the same `Panicked`.

- **Alternative:** a panic doesn't count (a bug is not the dependency's
  health); a panicking trial would then need another way to free its slot.

### 6. The guard stays synchronous when the recovery is

Admission is a chain of `Vow`s on the machine's sends, so a synchronous
recovery's guarded call settles at once. Since
[decision 16](#16-a-report-that-panics-releases-the-trial-owner-decided-2026-11-29)
(owner, 2026-11-29) the report's send is in the chain too: the guarded call
settles once its report has, which for a synchronous table is at once.

### 7. Turnaway reasons

`Turnaway` is `{ state, reason }`, with `reason` `"cooling down"` (open,
before the probe rule allows a trial), `"trial in flight"` (half open) or
`"busy"` (the breaker moved while the call was being admitted, which only a
re-entrant call can cause).

### 8. Defaults

`trips` defaults to `consecutiveFailures(5)` and `probes` to
`cooldown(30_000)`. `clock` has no default: it is never `Date.now()` unless
passed.

### 9. The stand-in has the residue's own type (owner, 2026-11-21)

No union in a guard's residue. `guard<T, R, E, C>({ recovery:
Recovery<T, R, E>, whenOpen: OpenPolicy<R, C> }): Recovery<T, R,
GuardError<E, C>>`: the policy's stand-in has the recovery's residue type
`R` (inferred from the recovery alone, through `NoInfer`), so a stand-in of
another type is a type error rather than a widened `R | S`. `failClosed`, a
`FailureMode<never, Turnaway>`, still fits any guard, since `FailureMode` is
covariant in its open side. Pinned in `src/breaker.test.ts` ("a stand-in
has the guarded recovery's own residue type").

### 10. An admission records its generation (owner decided, 2026-11-24)

An `Admission` is `{ through, generation }`: `through` is `"closed"` or
`"trial"` as before, and `generation` is the machine's generation
([machine decision 13](./machine.md)) when the call was let through:
`machine.generation()` for a closed call, the trial transition's
`toGeneration` for the trial. `Closed` holds `{ failures, era }`, where the
**era** is the generation the breaker closed at (`0` for a new breaker).
In `Closed`, a result whose admission generation is below the era is
refused as `"earlier era"`, so a straggler from an earlier closed era never
counts in a later one; a result admitted in the current era counts, though
every counted result moves the generation past it.

- **Why the era lives in `Closed`:** every transition moves the generation,
  self-transitions included, so the generation alone can't say whether the
  breaker left `Closed` since a call was admitted; the start of the current
  closed era has to be held somewhere, and the snapshot is the breaker's
  only state. This changes the given `Closed(failures)` to
  `Closed({ failures, era })`.
- **How the era is found:** a successful trial closes the breaker at the
  closing transition's own generation, read from the handler's arrival
  ([decision 11](#11-the-trial-closes-at-the-generation-its-handler-sees-owner-decided-2026-11-24)).
- **Alternative:** the breaker's own era counter in `Closed`, not tied to
  the machine. It works, but the owner chose the machine's generation.
- **Pinned** in `src/breaker.test.ts` ("a call let through in an earlier
  closed era doesn't count in a later one"), which fails with the era
  check removed.

### 11. The trial closes at the generation its handler sees (owner decided, 2026-11-24)

A handler's `Arrival` carries the machine's `generation`
([machine decision 14](./machine.md)), so `HalfOpen`'s `success` handler
closes the breaker at `generation + 1`: the `toGeneration` of the
transition it makes, which is the generation the new `Closed` snapshot
holds. The era no longer depends on the trial's admission generation
still being the machine's when its result arrives.

- **Why:** the era is read from the machine at the moment it closes,
  instead of reasoned from what `HalfOpen` refuses in between.
- **Unchanged:** the era is still the generation of the `Closed` snapshot
  that began it, so the `Closed({ failures: 0, era: 6 })` assertions
  stand.

### 12. The breaker hands out main values (owner decided, 2026-11-24)

The breaker has no main/mini split, so what it returns is the main form
([#109](https://github.com/ben-laird/sekhmet/issues/109)): a guard is a
main `Recovery`, which settles with main `Outcome`s, and `failClosed`
answers with a main `FailureMode`. An `OpenPolicy` may still answer with a
mini `FailureMode`, since a policy is the caller's input and a main value
subclasses the mini one.

- **Why:** a package with no split chooses for its callers; with the
  machine's sends now main too ([machine decision 15](./machine.md)),
  the breaker's and the machine's outcomes compare equal.
- **Kept mini:** the guard's internal outcomes; the main `Recovery`
  converts them as it settles.
- **Pinned** in `src/breaker.test.ts` ("a breaker hands out main values").

### 13. The breaker's enums are structured like `Option` (owner decided, 2026-11-24)

`BreakerState`, `GuardError` and the new `BreakerEvent` are each a
main/mini feature with its own export paths
([#110](https://github.com/ben-laird/sekhmet/issues/110)), as
`@sekhmet/issue`'s `attempt` and `state` are: a mini core (the exported
variants type, the class, a constructor per variant), mini predicates
(`isX`, and `isXAnd` for a variant that holds a value, with the
false-branch overload pair), and a main class generated by `gen-main`.
The root export hands out the main forms
([decision 12](#12-the-breaker-hands-out-main-values-owner-decided-2026-11-24)).

- `@sekhmet/breaker/state`: `Closed({ failures, era })`, `Open(since)`,
  `HalfOpen(trials)`; `isClosed(And)`, `isOpen(And)`, `isHalfOpen(And)`.
  The era stays on the snapshot (owner, 2026-11-24). `breaker.state()`
  and a `Turnaway`'s `state` are main `BreakerState`s.
- `@sekhmet/breaker/event`: `success(admitted)`, `failure(admitted)`,
  `probe()`, `trial()`; `isSuccess(And)`, `isFailure(And)`, `isProbe`,
  `isTrial`. It replaces the hand-written event constructors and the
  `BreakerEvent = Event<BreakerSpec>` alias. **Each constructor returns its
  own variant** (`Enum<Isolate<BreakerEventVariants, "probe">> &
  BreakerEvent`), not the whole enum as `Option`'s do, so it fits
  `sendFrom` from a narrowed snapshot, whose state accepts only some kinds.
  _A fifth variant, `release(admitted)`, with `isRelease(And)`, came with
  [decision 16](#16-a-report-that-panics-releases-the-trial-owner-decided-2026-11-29)
  (owner, 2026-11-29); `admission` and the `Admission` unwraps read it
  too._ _The kinds and constructors are PascalCase since [19](#19-breakerevents-kinds-are-pascalcase-owner-decided-2026-11-30)._
- `@sekhmet/breaker/guard-error`: `Failed(error)`, `Blocked(details)`;
  `isFailed(And)`, `isBlocked(And)`.
- `BreakerSpec` and `BreakerRefusal` live in `src/spec.ts`;
  `BreakerSnapshot` is gone (`BreakerState` is the snapshot).
- **Pinned** in each feature's `*.test.ts`; the event constructors' fit to
  `sendFrom` in `src/event/mini/core.test.ts`.

### 14. The breaker's enums get the full `Option`-style set (owner decided, 2026-11-24)

Beside their cores and predicates
([decision 13](#13-the-breakers-enums-are-structured-like-option-owner-decided-2026-11-24)),
`BreakerState`, `BreakerEvent` and `GuardError` have what `Option` and
`Result` have, laid out the same way (`accessors.ts`, `unwrap.ts`,
`transform.ts`), each with its own export path:

- **Accessors**, named for what the variant holds, as an `Option`:
  `count`, `since` and `trials` (`BreakerState`); `admission`
  (`BreakerEvent`, for `success` or `failure`); `error` and `details`
  (`GuardError`). _Superseded by
  [18](#18-accessors-are-named-after-their-variant-owner-decided-2026-11-30)
  (2026-11-30): `BreakerState`'s and `GuardError`'s accessors are named
  after their variants._
- **Unwraps**, per variant that holds a value:
  `expect…`/`unwrap…`/`unwrap…Or`/`unwrap…OrElse` for `Closed`, `Open` and
  `HalfOpen`; for `Admission` (either result event); for `Failed` and
  `Blocked`. The `…OrElse` fallback is given the whole value;
  `unwrap…` panics with `"<Enum> unwrap<Variant> failed!"`.
- **Transforms** where a variant's type is a type parameter:
  `mapFailed` and `mapBlocked` on `GuardError` (its main class's mappers).
  `BreakerState` and `BreakerEvent` hold fixed types, so a `map` would
  only return the same type; none is added.
- **Pinned** in each feature's `accessors.test.ts`, `unwrap.test.ts` and
  `transform.test.ts`.

### 15. Replayed onto main's protocols (2026-11-29)

`proto/breaker-v3` replays the breaker onto `proto/machine-v2` (the machine
on main) and brings it to main's rules. No numbered decision changed; each
change follows a rule the owner set for every package:

- **`PanicBoundary`** (#114, #125): `BreakerOptions["panics"]` is
  `@sekhmet/panic/mini`'s `PanicBoundary`, which the root's runtime
  satisfies, since the machine no longer exports its own alias. The
  breaker catches nothing itself (_until decision 17, which runs
  `whenOpen` under it_): its rules run as the machine's handlers,
  under the machine's one `catchUnwind` (machine decision 18), and a
  guarded recovery's panic still settles `Panicked` and counts as a
  failure (decision 5).
- **Main values** (#109, decision 12): a guard is main
  `@sekhmet/issue`'s `Recovery`, so a guarded call is a main `Vow` of a
  main `Outcome`; the machine's sends are main too. Examples and the
  README read them with methods (`.wait()`, `.unwrap()`). Internals still
  read vows and outcomes with mini functions.
- **Generated mains** regenerated with main's gen-main: the
  `unwrap…OrElse` fallbacks of `BreakerState` and `GuardError` are now
  given a main value.
- **`FailureMode`** comes with it, as `@sekhmet/enum/failure-mode`: it
  isn't on main yet, and already had the `Option`-style structure (#110).
- **Pinned** in `src/breaker.test.ts` ("a breaker hands out main values":
  a guarded call is a main `Vow`).

### 16. A report that panics releases the trial (owner decided, 2026-11-29)

A guarded call reports its result to the machine, and the handler that
takes the report may read the clock or a rule (`HalfOpen`'s `failure`
reopens at `clock()`; `Closed`'s `failure` asks `trips`). If one throws,
the machine reports the panic once and settles that send `Panicked`,
leaving its state as it was. The guard used to drop the report's send, so
a panicking trial kept its slot: the breaker stayed `HalfOpen(1)` and
turned every later call away as `"trial in flight"`, against decision 5.

- **The guard reads the report's outcome.** A `Panicked` report settles
  the guarded call `Panicked` with the same payload, passed through and
  never reported again. When the call itself panicked, its own panic is
  the one it settles with. The guard stays synchronous for a synchronous
  recovery (decision 6).
- **`release(admitted)` frees the slot.** On a `Panicked` report the guard
  sends `release`, a fifth `BreakerEvent` variant whose handler reads
  neither the clock nor a rule, so it can't panic the same way. `HalfOpen`
  takes a trial's release and goes to `HalfOpen(0)`, so the next call runs
  as the trial. Its refusal of a closed call's release (`"not the trial"`)
  is defensive: a closed call's report only panics in `Closed`, so that
  release never reaches `HalfOpen`.
- **`release` is unhandled in `Closed`** (owner decided, 2026-11-29): the
  send comes back `Unhandled`, and the failure count and the generation
  stay as they were, with no second `trips` call. A release in `Closed`
  has nothing to free, and the failure whose report panicked isn't
  counted.
- **Not chosen:** a trial lease (`HalfOpen({ trials, since })`, reclaiming
  a trial that hasn't reported in time), which would also cover a guarded
  recovery that never settles. That still holds its slot.
- **Pinned** in `src/breaker.test.ts` ("a trial whose report panics
  settles Panicked and releases its slot", "a closed call whose trip rule
  panics settles Panicked and leaves the count", "an async trial that
  panicked keeps its own panic when its report panics too", "an async
  trial that failed settles with its report's panic").

### 17. The open-state policy runs under the panic boundary (owner decided, 2026-11-29)

A guard answers a turnaway by calling `whenOpen`. It used to call it bare:
when the call was turned away at once, a throw came straight out of the
guarded call's `run`; when it was turned away later, from inside the
machine's queue (a call made re-entrantly, from a rule), the throw landed
in the machine's drain, unreported and not a `Panicked`, and escaped
whichever send drove the drain, against the panic rules ("catch where no
caller is waiting").

- **The guard runs `whenOpen` under the breaker's `panics`**
  (`catchUnwind`, flattened with `fromCaught`; since #311 the boundary's
  `Outcome<Result<R, …>>` is the guard's, with no flattening): a throw is
  reported once
  and the guarded call settles `Panicked` with it, whether the turnaway
  came at once or later. A policy that answers is unchanged: `FailedOpen`
  settles `Ok(residue)`, `FailedClosed` settles `Err(Blocked(details))`
  (decision 2).
- **A double fault settles the call and escapes once** (owner decided,
  2026-11-29, following machine's 609b0f8). If the hook throws while
  reporting the policy's panic, the guarded call still settles `Panicked`
  with the policy's own payload (the guard settles its own vow first), and
  the `Panic (panic/HookFailure)` then escapes, never reported again:
  - **turned away at once:** out of the guarded call's `run`, so the caller
    gets the throw;
  - **turned away later**, from inside the machine's queue: out of
    whichever send drained the queue, once the queue has drained. The
    machine's settle boundary passes a dependent's `Panic (panic/HookFailure)`
    through unreported (machine decision 18), so the hook never sees its
    own failure, and nothing is left stranded or busy.

  A report's double fault (decision 16) escapes the same way for a
  synchronous recovery; for an asynchronous one it is thrown where the
  recovery's vow settles, outside any caller, where it becomes an unhandled
  rejection, and the guarded call may never settle.
- **Documented** in `OpenPolicy`'s and `GuardOptions["whenOpen"]`'s TSDoc.
- **Pinned** in `src/breaker.test.ts` ("a whenOpen that throws settles the
  turned-away call Panicked", "a whenOpen that throws for a call turned
  away later settles it Panicked"), both on the synchronous path; both fail
  without the boundary. The double faults in "a whenOpen double fault
  settles the call with the policy's panic and escapes" and "a queued
  whenOpen double fault settles that call, escapes once, and strands
  nothing", the queued one failing without the fix.

### 18. Accessors are named after their variant (owner decided, 2026-11-30)

Supersedes decision 14's accessor names. An accessor is the camelCase of
the variant it reads, as `Result`'s `ok` and `err` are (the patterns skill, "Every
enum is structured like `Option` and `Result`", #110): `BreakerState`'s
`count`, `since` and `trials` become `closed`, `open` and `halfOpen`, and
`GuardError`'s `error` and `details` become `failed` and `blocked`, with no
aliases (pre-1.0). The unwraps already used the variant's name
(`unwrapClosed`, `expectBlocked`, …) and are unchanged.

- **`BreakerEvent` is left as it is.** Its kinds are lowercase (`success`,
  `failure`, `probe`, `trial`, `release`), as the owner gave them
  ([Given](#given-owner-2026-11-21)), and its constructors share them, so
  an accessor named after a variant would collide with its constructor.
  Conforming means renaming the kinds, an open question for the owner.
  Its `admission` reads the admission any result event holds. _Superseded
  by [19](#19-breakerevents-kinds-are-pascalcase-owner-decided-2026-11-30): the owner renamed the kinds._
- **Pinned** in each feature's `accessors.test.ts`.

### 19. BreakerEvent's kinds are PascalCase (owner decided, 2026-11-30)

Supersedes the lowercase event kinds of the [Given](#given-owner-2026-11-21)
(2026-11-21) and decision 18's `BreakerEvent` bullet. The variant-name rule
(the patterns skill, "A variant has one name", #110) now covers predicates and
unwraps too, and the owner renamed the kinds so the event conforms, with
no aliases (the breaker is unpublished):

- **Kinds and constructors:** `success`, `failure`, `probe`, `trial` and
  `release` become `Success`, `Failure`, `Probe`, `Trial` and `Release`,
  as kinds (the machine table's keys and `BreakerSpec`'s accepted events)
  and as constructors. The predicates (`isSuccess`, `isFailureAnd`, …)
  already used the variant names and are unchanged. `Admission.through`'s
  `"closed"` and `"trial"` are values, not kinds, and stay lowercase.
- **Accessors:** `success`, `failure` and `release`, each `Some` of its own
  variant's admission, replace `admission`, which read any of the three.
  An accessor is never named for the payload, and nothing outside the
  event's own tests read `admission`: the breaker matches on the event.
- **Unwraps:** `expectAdmission`, `unwrapAdmission`, `unwrapAdmissionOr`
  and `unwrapAdmissionOrElse` become a set per variant that holds an
  admission: `expectSuccess`, `unwrapSuccess`, `unwrapSuccessOr`,
  `unwrapSuccessOrElse`, and the same for `Failure` and `Release`.
- **Pinned** in `src/event/mini/core.test.ts`, `accessors.test.ts` and
  `unwrap.test.ts`, and `src/event/main/mod.test.ts`.

### 20. Breaker hosts `Recovery` until Effect covers it (owner decided, 2026-12-03)

`Recovery`, with all its combinators (`or`, `orElse`, `firstOf`, `retry`,
`when`, `fromPromise`, the transforms) and its tests, moved here from
`@sekhmet/issue`, unchanged, as a main/mini feature:
`@sekhmet/breaker/recovery` (main, also re-exported by the root) and
`…/recovery/mini` (with `/mini/<module>` paths), generated by gen-main as
before. The guard takes and returns the breaker's own `Recovery`, so the
breaker no longer depends on `@sekhmet/issue`. `Recovery` is unpublished
with the breaker. This replaces the [Given](#given-owner-2026-11-21)'s
"an `@sekhmet/issue` `Recovery`" and decision 3's `@sekhmet/issue`
`fromPromise`. ([#164](https://github.com/ben-laird/sekhmet/issues/164).)

- **Why here:** once an issue has no state, `Recovery` is a fallible,
  maybe-async function `(value: T) => Vow<Outcome<R, E, unknown>>` (since
  #311, `Vow<Outcome<Result<R, E>>>`: [panic decision 8](panic.md#8-outcome-has-two-variants-okt-and-panickedp-311)) with
  combinators, which overlaps `@sekhmet/effect`'s `Effect`, and the breaker
  is its only package user. Moving it here creates no JSR package only to
  retire it.
- **Why not onto Effect now:** the breaker needs three things Effect lacks
  today: a per-call `run(value)` with no `Runtime`, settling synchronously
  when the work is sync with no scheduler (decision 6); and `Panicked`
  reported through a caller's `PanicBoundary` (decision 5). It uses no
  combinator. [#249](https://github.com/ben-laird/sekhmet/issues/249) plans
  all three for Effect, and the breaker moves onto it afterwards.
- **Differences to settle then:** Recovery's `or` reruns on the same value,
  while Effect's feeds the error in as input; the breaker on Effect's guard
  parts weighs about +8.3 KB minified (+2.4 KB gzip) over today's 43.8 KB;
  and Effect would add cancellation with cleanup, which the breaker lacks
  (`tests/integration/breaker-under-jobs.test.ts`).
- **Its own decisions came with it:** issue's decisions
  [6](issue.md#6-orelse-drops-the-first-error),
  [9](issue.md#9-firstof-takes-a-non-empty-list),
  [10](issue.md#10-frompromise-mirrors-vows-contract),
  [11](issue.md#11-retrys-times-counts-retries),
  [16](issue.md#16-firstof-and-retry-loop-instead-of-nesting),
  [18](issue.md#18-a-panic-in-an-async-repair-goes-to-the-panic-hook-and-settles-as-panicked),
  [20](issue.md#20-orelse-and-firstof-take-the-wider-residue-without-a-union)
  and [21](issue.md#21-or-takes-a-recovery-orelse-builds-one-from-the-error)
  govern `Recovery` here.
- **Ruled out:** a new `@sekhmet/recovery` package (a name we would likely
  retire), and leaving `Recovery` in issue until #249 (issue would keep
  depending on enum and vow).

### 21. The breaker's panics carry an issue (owner decided, 2026-12-03)

Part of [#164](https://github.com/ben-laird/sekhmet/issues/164)'s step 4:
every panic the breaker raises is a `Panic` whose cause is an
`@sekhmet/issue` issue, so a report names a stable code and the facts.

- **Unwraps raise enum's issue.** `BreakerState`'s, `BreakerEvent`'s and
  `GuardError`'s `expect…` and `unwrap…` call enum's `assertIsolated` with
  their message: a failed one throws `Panic (enum/UnexpectedVariant)` with
  the caller's (or the default) message, and facts
  `{ expected: [kind], actual: self, cause?: payload }`. There is no
  breaker code for an unwrap; before, the cause was the enum itself.
- **`breaker/InvalidRetryTimes`:** `retry` given a `times` that isn't a
  non-negative integer. Issue message "retry's times must be a
  non-negative integer.", value `{ times }`. The panic's message names the
  count with `@sekhmet/panic`'s `describeThrown`, which never throws, since
  one from untyped code may be a Proxy or have a throwing `toString`.
- **`breaker/MissingRecovery`:** `firstOf` reached an index it holds no
  recovery at, which only a list with a hole (past the types) can cause.
  Issue message "firstOf has no recovery at an index it tries.", value
  `{ index, count }`. It was named `Unreachable`, a name for no breaker
  concept.
- **Dependency:** the breaker imports `@sekhmet/issue`'s mini subpaths
  again (`issue`, `raiseToPanic`), only to describe these panics; the guard
  still knows nothing of issues (decision 20).
- **Pinned** in `src/recovery/mini/combinators.test.ts` and each enum's
  `unwrap.test.ts`.

## How the machine carried it (2026-11-21)

- **Well:** the table reads as the state diagram; refusals carry the
  reasons; `sendFrom` made admission compare-and-swap; the writer stays
  private to the breaker, so callers can only read the state.
- **Friction:** see the "Findings from the breaker" section of
  [`machine.md`](./machine.md).
