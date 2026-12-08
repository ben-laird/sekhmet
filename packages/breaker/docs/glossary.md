---
kind: reference
---

# Glossary

The terms of `@sekhmet/breaker`'s ubiquitous language, each named the way the
code names it. Terms Sekhmet's packages share, such as
[`Enum`](../../../docs/glossary.md#enum) and [variants](../../../docs/glossary.md#variant),
[`Option`](../../../docs/glossary.md#option), [`Result`](../../../docs/glossary.md#result),
[`Outcome`](../../../docs/glossary.md#outcome), [`Vow`](../../../docs/glossary.md#vow),
[`Panic`](../../../docs/glossary.md#panic), [panic boundaries](../../../docs/glossary.md#panic-boundary), and
[main and mini](../../../docs/glossary.md#main-and-mini), live in the
[root glossary](../../../docs/glossary.md) and aren't redefined here.
Nor are the terms of the packages the breaker is built
on: `@sekhmet/machine`'s rejection (see its
[glossary](https://github.com/ben-laird/sekhmet/blob/main/packages/machine/docs/glossary.md); a breaker's snapshot, event and
generation are that machine's), and `@sekhmet/enum`'s `FailureMode`, which an open-state policy answers
with. The
[decision record](https://github.com/ben-laird/sekhmet/blob/main/docs/decisions/breaker.md)
says why each term is shaped the way it is.

## The breaker and its states

- **Breaker** (`Breaker`): the handle that guards calls to a dependency. Its
  predicates (`isClosed()`, `isOpen()`, `isHalfOpen()`) are booleans, since
  its state moves.
- **Closed** (`Closed({ failures, era })`): calls go through; failures in a
  row are counted, in the current era.
- **Era** (`ClosedCount["era"]`): the machine generation a breaker closed
  at. A result whose call was let through before it doesn't count. It stays
  put while the breaker is closed; the generation doesn't.
- **Generation** (`generation()`): how many transitions the breaker has
  made, its machine's
  [generation](https://github.com/ben-laird/sekhmet/blob/main/packages/machine/docs/glossary.md#handling-events):
  0 for a new breaker, and one more for each counted result, trip, probe,
  trial and trial's result. A turned-away call or a refused result leaves
  it. Not the era: every result counted while closed moves the generation
  past it.
- **Open** (`Open(since)`): calls are turned away until the probe rule
  allows a trial. An open breaker _blocks_, the electrical sense.
- **Half open** (`HalfOpen(trials)`): one trial at a time probes the
  dependency; its result closes or reopens the breaker.
- **Snapshot** (`BreakerState`, `@sekhmet/breaker/state`, `state()`): the
  state at one moment, to narrow; it never changes.

## Recoveries

- **Recovery** (`Recovery<T, R, E>`, `@sekhmet/breaker/recovery`): a typed
  repair, sync or async: a `Struct` wrapping
  `(value: T) => Vow<Outcome<Result<R, E>>>`, which a guard wraps. It
  settles `Ok` with a `Result` (`Ok` with a residue, or `Err` with an
  error) when its repair returns, or `Panicked` with the payload of a bug, and knows nothing about `@sekhmet/issue`: run it on an
  issue's value. It lives here until `@sekhmet/effect`'s `Effect` covers it.
- **Residue** (`R`): what a recovery yields when it succeeds.
- **Repair**: the function a recovery wraps, or the promise-returning one
  `fromPromise` takes.
- **Run** (`run`): call a recovery on a value; it hands back a `Vow` of an
  `Outcome` of a `Result`, settled before `run` returns when the recovery is sync.
- **Composition**: `or`, `orElse` and `firstOf` try recoveries in order
  until one succeeds; `retry` runs one again after each failure; `when`
  runs one only for values that pass a test. Each stops at `Panicked`.

## Panics

Each is a `Panic` named after its issue's code, with an `@sekhmet/issue`
issue as its cause.

- **`breaker/InvalidRetryTimes`**: `retry` was given a `times` that isn't
  a non-negative integer. Its value is `{ times }`.
- **`breaker/MissingRecovery`**: `firstOf` reached an index it holds no
  recovery at (a list with a hole). Its value is `{ index, count }`.
- **A failed unwrap** (`expectClosed`, `unwrapFailed`, …) raises
  `@sekhmet/enum`'s `enum/UnexpectedVariant`, as every enum's does.

## Rules

- **Trip rule** (`TripRule`, `consecutiveFailures(n)`): should `Closed`
  open, after a failure?
- **Probe rule** (`ProbeRule`, `cooldown(ms)`): may `Open` let a trial
  through now?
- **Clock** (`Clock`): the time now; a parameter, never `Date.now()`.

## Calls

- **Guard** (`breaker.guard({ recovery, whenOpen })`): a recovery wrapped in
  the breaker. A call it lets through runs the recovery, and its outcome is
  reported: `Ok` as a success, `Err` or `Panicked` as a failure. A call it
  turns away never runs; the open-state policy answers it.
- **Admission** (`Admission`: `{ through, generation }`): how a call got
  through (closed, or as the trial) and at which machine generation; its
  result carries it.
- **Event** (`BreakerEvent`, `@sekhmet/breaker/event`: `Success(a)`,
  `Failure(a)`, `Probe()`, `Trial()`, `Release(a)`): what the breaker's
  machine is sent: a call's result, a probe, a trial or a release. Each
  constructor returns its own variant, and `success`, `failure` and
  `release` read the admission of their own variant as an `Option`.
- **Trial** (`Trial()`): the one call a half-open breaker lets through.
- **Release** (`Release(admitted)`): frees the trial slot of a call whose
  result panicked while being reported (a clock or rule that threw); it
  reads neither.
- **Turnaway** (`Turnaway`): a call the breaker would not let through, and
  why: `"cooling down"`, `"trial in flight"` or `"busy"`.
- **Open-state policy** (`OpenPolicy`, `failClosed`): what a guard answers
  a turnaway with: a stand-in of the residue's own type (`FailedOpen`) or a
  block (`FailedClosed`).
- **Guard error** (`GuardError`, `@sekhmet/breaker/guard-error`:
  `Failed(e)`, `Blocked(c)`): how a guarded call failed: its own error, or
  blocked.

## "Open" means opposite things in two terms

Both are kept. An open _breaker_ blocks calls. Failing _open_ (`FailedOpen`,
from `@sekhmet/enum/failure-mode`) lets the caller through, here with a
stand-in residue.
