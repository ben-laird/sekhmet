---
id: D131
title: 'A panic in an async repair goes to the panic hook, and settles as `Panicked`'
status: accepted
date: 2026-11-20
decision-makers: []
scope: issue
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["issue#18"]
---

# D131: A panic in an async repair goes to the panic hook, and settles as `Panicked`

_Moved by [26](D0139-recovery-moves-to-sekhmet-breaker-owner-2026-12-03.md) (2026-12-03, #164): it now governs `@sekhmet/breaker/recovery`; what it says of attempts and issues is superseded by [25](D0138-an-issue-has-no-state-owner-2026-12-02.md)._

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
  `Outcome<Result<R, E>>`, with `Recovery` now in breaker; [panic decision 8](D0262-outcome-has-two-variants-ok-t-and-panicked-p-311.md).)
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
  [panic's decision 1](D0255-foreign-throws-are-wrapped-at-the-boundary-164.md).)_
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
[Ported to main's protocols](../design/issue.md#ported-to-mains-protocols-2026-11-29)._

