# Breaker design

_Each numbered decision below is now its own hu record in
[`docs/decisions/`](../decisions/README.md), scope `breaker`, listed by its
new id and, in parentheses, the id it had here. This page keeps the rest of
the old decision record: the overview, the groupings and the prose between
the decisions._

> The decision record for `@sekhmet/breaker`, kept as project history. The
> user docs are the package's [README](../../packages/breaker/README.md).

Status: **Proposed** (2026-11-21). The package is an unpublished prototype
(`"publish": false`) on the `proto/breaker-v3` branch, built on
`proto/machine-v2` and replayed onto main's protocols on 2026-11-29
([decision 15](../decisions/D0081-replayed-onto-main-s-protocols-2026-11-29.md)).
[#103](https://github.com/ben-laird/sekhmet/issues/103) is the tracker; this
file is the source of truth for the decisions. Every choice below is a first
choice made while prototyping, for the owner to accept or replace.

The decisions are numbered in the order they were made. Later ones refine or
replace earlier ones; where they do, the earlier text stays, marked
_superseded_ with a link to its successor.

## Given (owner, 2026-11-21)

- States `Closed(failures)` (now `Closed({ failures, era })`, see
  [decision 10](../decisions/D0076-an-admission-records-its-generation-owner-decided-2026-11-24.md)),
  `Open(since)` and `HalfOpen(trials)`; events
  `success`, `failure`, `probe`, and `trial` as its own event. _The
  lowercase kinds were superseded by [19](../decisions/D0085-breakerevent-s-kinds-are-pascalcase-owner-decided-2026-11-30.md) (2026-11-30): they are
  `Success`, `Failure`, `Probe` and `Trial`._
- The trip rule, the probe rule and the clock are parameters (seams now);
  v1 rules are consecutive failures and a cooldown read from the clock.
- One trial at a time in `HalfOpen`.
- Built on `@sekhmet/machine`: predicates are booleans, `state()` is a
  narrowable snapshot.
- `breaker.guard(recovery)` wraps an `@sekhmet/issue` `Recovery`, with an
  open-state policy that answers `FailedOpen`/`FailedClosed`
  (`@sekhmet/enum/failure-mode`, #101). _`Recovery` is the breaker's own
  since [20](../decisions/D0086-breaker-hosts-recovery-until-effect-covers-it-owner-decided.md)
  (2026-12-03)._

## Decisions (prototype, 2026-11-21)

- [D67](../decisions/D0067-a-guard-takes-the-recovery-and-its-open-state-policy.md) (1): A guard takes the recovery and its open-state policy
- [D68](../decisions/D0068-what-a-guard-answers-while-open.md) (2): What a guard answers while open
- [D69](../decisions/D0069-only-recovery-is-guarded.md) (3): Only `Recovery` is guarded
- [D70](../decisions/D0070-a-result-carries-how-its-call-got-through.md) (4): A result carries how its call got through
- [D71](../decisions/D0071-a-panic-counts-as-a-failure-and-passes-through.md) (5): A panic counts as a failure, and passes through
- [D72](../decisions/D0072-the-guard-stays-synchronous-when-the-recovery-is.md) (6): The guard stays synchronous when the recovery is
- [D73](../decisions/D0073-turnaway-reasons.md) (7): Turnaway reasons
- [D74](../decisions/D0074-defaults.md) (8): Defaults
- [D75](../decisions/D0075-the-stand-in-has-the-residue-s-own-type-owner-2026-11-21.md) (9): The stand-in has the residue's own type (owner, 2026-11-21)
- [D76](../decisions/D0076-an-admission-records-its-generation-owner-decided-2026-11-24.md) (10): An admission records its generation (owner decided, 2026-11-24)
- [D77](../decisions/D0077-the-trial-closes-at-the-generation-its-handler-sees-owner.md) (11): The trial closes at the generation its handler sees (owner decided, 2026-11-24)
- [D78](../decisions/D0078-the-breaker-hands-out-main-values-owner-decided-2026-11-24.md) (12): The breaker hands out main values (owner decided, 2026-11-24)
- [D79](../decisions/D0079-the-breaker-s-enums-are-structured-like-option-owner-decided.md) (13): The breaker's enums are structured like `Option` (owner decided, 2026-11-24)
- [D80](../decisions/D0080-the-breaker-s-enums-get-the-full-option-style-set-owner.md) (14): The breaker's enums get the full `Option`-style set (owner decided, 2026-11-24)
- [D81](../decisions/D0081-replayed-onto-main-s-protocols-2026-11-29.md) (15): Replayed onto main's protocols (2026-11-29)
- [D82](../decisions/D0082-a-report-that-panics-releases-the-trial-owner-decided-2026.md) (16): A report that panics releases the trial (owner decided, 2026-11-29)
- [D83](../decisions/D0083-the-open-state-policy-runs-under-the-panic-boundary-owner.md) (17): The open-state policy runs under the panic boundary (owner decided, 2026-11-29)
- [D84](../decisions/D0084-accessors-are-named-after-their-variant-owner-decided-2026.md) (18): Accessors are named after their variant (owner decided, 2026-11-30)
- [D85](../decisions/D0085-breakerevent-s-kinds-are-pascalcase-owner-decided-2026-11-30.md) (19): BreakerEvent's kinds are PascalCase (owner decided, 2026-11-30)
- [D86](../decisions/D0086-breaker-hosts-recovery-until-effect-covers-it-owner-decided.md) (20): Breaker hosts `Recovery` until Effect covers it (owner decided, 2026-12-03)
- [D87](../decisions/D0087-the-breaker-s-panics-carry-an-issue-owner-decided-2026-12-03.md) (21): The breaker's panics carry an issue (owner decided, 2026-12-03)

## How the machine carried it (2026-11-21)

- **Well:** the table reads as the state diagram; refusals carry the
  reasons; `sendFrom` made admission compare-and-swap; the writer stays
  private to the breaker, so callers can only read the state.
- **Friction:** see the "Findings from the breaker" section of
  [`machine.md`](machine.md).
