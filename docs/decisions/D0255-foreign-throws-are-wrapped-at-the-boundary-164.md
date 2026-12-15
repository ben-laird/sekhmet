---
id: D255
title: 'Foreign throws are wrapped at the boundary (#164)'
status: accepted
date: 2026-11-30
decision-makers: []
scope: panic
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["panic#1"]
---

# D255: Foreign throws are wrapped at the boundary (#164)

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
  [decision 3](D0257-the-panic-class-lives-in-primordials-164.md), the class is
  primordials', so a copy means a copy of primordials, not of this package;
  since [decision 4](D0258-a-panic-is-recognized-across-copies-270.md),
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
  [decision 3](D0257-the-panic-class-lives-in-primordials-164.md) has the same
  measurements after it.
- **The same value thrown again is a new panic** _(superseded the same day by
  [decision 2](D0256-a-runtime-remembers-each-thrown-object-s-wrapper-164.md), for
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
  [decision 8](D0262-outcome-has-two-variants-ok-t-and-panicked-p-311.md),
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
  reported as itself: [vow 9](D0298-several-throws-are-one-panic-with-an-issue-cause-164.md).)_
- **Main and mini runtimes behave the same**: main wraps a mini runtime.

