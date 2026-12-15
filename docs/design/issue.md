# Issue design

_Each numbered decision below is now its own hu record in
[`docs/decisions/`](../decisions/README.md), scope `issue`, listed by its new
id and, in parentheses, the id it had here. This page keeps the rest of the
old decision record: the overview, the groupings and the prose between the
decisions._

> The decision record for `@sekhmet/issue`, kept as project history. The user
> docs are the package's [README](../../packages/issue/README.md) and its
> [`docs/`](../../packages/issue/docs/) pages, and the API reference is on
> [JSR](https://jsr.io/@sekhmet/issue/doc).

Status: **Accepted** (2026-12-01, released as 0.5.0); revised by
[#164](https://github.com/ben-laird/sekhmet/issues/164) (2026-12-03): an issue
is a plain description with no state, and `Recovery` moved to
`@sekhmet/breaker` (decisions
[25](../decisions/D0138-an-issue-has-no-state-owner-2026-12-02.md) and
[26](../decisions/D0139-recovery-moves-to-sekhmet-breaker-owner-2026-12-03.md)); step 4 of #164
recognizes an issue by its shape
([27](../decisions/D0140-an-issue-is-recognized-by-its-shape-owner-2026-12-03.md)) and makes
one a panic with `raiseToPanic`
([28](../decisions/D0141-raisetopanic-makes-an-issue-a-panic-named-after-its-code.md)). The first implementation was on the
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

- [D114](../decisions/D0114-an-issue-is-one-occurrence-with-a-state-that-switches-in.md) (1): An issue is one occurrence, with a state that switches in place
- [D115](../decisions/D0115-issue-is-invariant.md) (2): Issue is invariant
- [D116](../decisions/D0116-a-cause-is-part-of-t-not-a-field.md) (3): A cause is part of `T`, not a field
- [D117](../decisions/D0117-a-recovery-is-a-typed-repair.md) (4): A recovery is a typed repair
- [D118](../decisions/D0118-attempt-how-an-attempt-ended.md) (5): Attempt: how an attempt ended
- [D119](../decisions/D0119-orelse-drops-the-first-error.md) (6): `orElse` drops the first error
- [D120](../decisions/D0120-severity-is-not-on-the-issue.md) (7): Severity is not on the issue
- [D121](../decisions/D0121-three-main-mini-features-no-root-export.md) (8): Three main/mini features, no root export

## Decisions taken while building v1 (2026-11-20, for review)

These weren't settled by the issue; each is open to the owner's review.

- [D122](../decisions/D0122-firstof-takes-a-non-empty-list.md) (9): `firstOf` takes a non-empty list
- [D123](../decisions/D0123-frompromise-mirrors-vow-s-contract.md) (10): `fromPromise` mirrors vow's contract
- [D124](../decisions/D0124-retry-s-times-counts-retries.md) (11): `retry`'s `times` counts retries
- [D125](../decisions/D0125-wrap-always-starts-unhandled.md) (12): `wrap` always starts unhandled
- [D126](../decisions/D0126-render-stops-at-a-handled-issue-and-at-a-repeat.md) (13): `render` stops at a handled issue and at a repeat
- [D127](../decisions/D0127-unwrapping-panics-through-sekhmet-panic.md) (14): Unwrapping panics through `@sekhmet/panic`
- [D128](../decisions/D0128-attempt-s-inspect-and-inspecterr-return-the-attempt.md) (15): Attempt's `inspect` and `inspectErr` return the attempt
- [D129](../decisions/D0129-firstof-and-retry-loop-instead-of-nesting.md) (16): `firstOf` and `retry` loop instead of nesting
- [D130](../decisions/D0130-issue-predicates-are-booleans-narrow-the-state-snapshot.md) (17): Issue predicates are booleans; narrow the state snapshot
- [D131](../decisions/D0131-a-panic-in-an-async-repair-goes-to-the-panic-hook-and.md) (18): A panic in an async repair goes to the panic hook, and settles as `Panicked`
- [D132](../decisions/D0132-the-main-classes-leave-a-method-bivariance-gap.md) (19): The main classes leave a method-bivariance gap
- [D133](../decisions/D0133-orelse-and-firstof-take-the-wider-residue-without-a-union.md) (20): `orElse` and `firstOf` take the wider residue, without a union
- [D134](../decisions/D0134-or-takes-a-recovery-orelse-builds-one-from-the-error.md) (21): `or` takes a recovery, `orElse` builds one from the error
- [D135](../decisions/D0135-enum-accessors-are-named-after-their-variant-owner-decided.md) (22): Enum accessors are named after their variant (owner decided, 2026-11-30)
- [D136](../decisions/D0136-enum-unwraps-and-transforms-are-named-after-their-variant.md) (23): Enum unwraps and transforms are named after their variant (owner decided, 2026-11-30)
- [D137](../decisions/D0137-issue-reads-the-same-as-issuestate-owner-decided-2026-11-30.md) (24): `Issue` reads the same as `IssueState` (owner decided, 2026-11-30)

## Descriptive only (owner, 2026-12-02 and 2026-12-03, #164)

[#164](https://github.com/ben-laird/sekhmet/issues/164) splits the package's
two jobs: describing problems, and recovering from them. Its recovery half
kept it from describing panics, because an issue was a value you recover
from and a panic is not. These two decisions supersede most of the ones
above; each superseded one is marked where it stands, and each that
moved with `Recovery` to breaker is marked as moved.

- [D138](../decisions/D0138-an-issue-has-no-state-owner-2026-12-02.md) (25): An issue has no state (owner, 2026-12-02)
- [D139](../decisions/D0139-recovery-moves-to-sekhmet-breaker-owner-2026-12-03.md) (26): `Recovery` moves to `@sekhmet/breaker` (owner, 2026-12-03)

## Issues inside Sekhmet's panics (owner, 2026-12-03, #164)

Step 4 of [#164](https://github.com/ben-laird/sekhmet/issues/164) makes an
issue the cause of Sekhmet's own panics, one package at a time. Issue goes
first, with what the others need from it.

- [D140](../decisions/D0140-an-issue-is-recognized-by-its-shape-owner-2026-12-03.md) (27): An issue is recognized by its shape (owner, 2026-12-03)
- [D141](../decisions/D0141-raisetopanic-makes-an-issue-a-panic-named-after-its-code.md) (28): `raiseToPanic` makes an issue a panic, named after its code (owner, 2026-12-03)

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
  [panic's decision 1](../decisions/D0255-foreign-throws-are-wrapped-at-the-boundary-164.md).)_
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
  see [22](../decisions/D0135-enum-accessors-are-named-after-their-variant-owner-decided.md)._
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
