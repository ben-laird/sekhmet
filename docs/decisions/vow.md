# Vow design

> The decision record for `@sekhmet/vow`, kept as project history. The user
> docs are the package's [README](../../packages/vow/README.md) and its
> [`docs/`](../../packages/vow/docs/) pages, and the API reference is on
> [JSR](https://jsr.io/@sekhmet/vow/doc).

`@sekhmet/vow` is a synchronous, promise-like value built on `Enum`: a vow is
`Pending` until resolved, then `Resolved` with its value, and its dependents
run inside the call that resolves it.

This record starts with the main/mini split (#111). The decisions are
numbered in the order they were made. Later ones refine or replace earlier
ones; where they do, the earlier text stays, marked _superseded_ with a link
to its successor.

## 1. Vow keeps minimal methods (superseded)

_Superseded by [decision 2](#2-a-main-vow-with-the-full-method-set-111) on
2026-11-28 (#111)._

`Vow` had no main form. Its package had only `src/mini`, and its root
re-exported the mini free functions (`map(vow, f)`, `wait(vow)`), so the
class carried no methods of its own beyond the `Enum` it extends. A main
`Vow` was left for later. This record's text is reconstructed from #111,
which names the decision it supersedes; the earlier decision itself was not
written down in the repository.

## 2. A main Vow with the full method set (#111)

_Decided by the owner on 2026-11-24 (needed now, not later) and 2026-11-28
(the full method set)._

- **`@sekhmet/vow` is the main, method-chaining `Vow`**, a class extending
  the mini `Vow` with every mini function as a method (`map`, `andThen`,
  `zip`, `zipWith`, `wait`, `value`, `poll`, `isResolved`, `isResolvedAnd`,
  `isPending`) and a static `fromMini`, like main `Option` and `Result`. A
  main user never needs to reach for mini.
- **Mini stays the minimal, tree-shakable form**, at `@sekhmet/vow/mini` and
  `@sekhmet/vow/mini/*`.
- **Main is generated from mini by `scripts/gen-main`.** Two gen-main
  additions make that possible: `construct: "executor"`, since `Vow`'s
  constructor takes an executor rather than a variant (a `fromMini` view is
  built with an executor that does nothing, then rebound to the mini vow's
  struct params, so it shares the mini vow's state and dependents); and the
  conversion of a returned interface's fields, so `vowWithResolver` returns
  a main `Vow` in its `VowWithResolver`.
- **Constructors return main vows:** `resolved`, `vowWithResolver`, `all` and
  `new Vow(executor)`. `value` and `poll` return `@sekhmet/enum`'s main
  `Option` and `Poll`, by the rule that a conversion to another feature's
  type returns that feature's main class.
- **Pointing the root at main is a breaking change**: the root no longer
  exports the free functions that became methods. Pre-1.0, that is a minor
  version bump.

Why: #109's rule is that a package with no main/mini split hands out main
values, and `Vow` is the most common of them, since every maybe-async API
returns one. Its root re-exporting mini left no main form to hand out.

## 3. Dependents' throws are a branded DependentsThrew (superseded)

_Superseded by
[decision 4](#4-whoever-resolves-a-vow-routes-each-dependents-throw-superseded) on
2026-11-28 (#125): the brand never shipped. Decided by the owner earlier the
same day._

- **When dependents throw, `resolve` throws vow's own `AggregateError`,**
  `DependentsThrew`, holding each throw unchanged, in the order the
  dependents ran. It is still an `AggregateError`.
- **A `DependentsThrew` built by anyone is treated the same.** The package
  exports the `DependentsThrew` type and the guard `isDependentsThrew` (a
  private brand, so the check runs no Proxy trap), but no constructor. The
  class is still reachable through a wrapper's `constructor`, and the owner
  chose not to seal it (2026-11-28): errors get no special protection, and
  code shouldn't care who made one. A user's plain `AggregateError`, or one
  merely named `DependentsThrew`, is never one.
- **A boundary reads `errors` defensively.** A wrapper whose entries are
  empty or not an array (emptied, replaced, built by hand) is reported
  itself, so no report is lost and `catchUnwind` never throws reading it.
- **The brand is per copy of the package.** An app with two copies of
  `@sekhmet/vow` has two brands. A wrapper from the other copy's vow fails
  this copy's check, so a boundary built on this copy reports it whole, and
  a payload in it that was already reported can be reported twice. Keep one
  copy of the package for report-once to hold.
- **A panic boundary unpacks it:** `@sekhmet/panic`'s `catchUnwind` reports
  each entry on its own, on its sync and its async path, flattening nested
  ones, with report-once dedup per entry. A user's own `AggregateError` stays
  one payload.

Why: when code resolves a vow itself on someone else's stack (waking a
waiter), `resolve` threw a fresh `AggregateError`, and `catchUnwind` reported
that wrapper. A dependent that rethrew an already-reported payload
(unwrapping a `Panicked`) was then reported twice, since the runtime's
report-once record never saw the payload itself. A plain `AggregateError`
couldn't be unpacked safely, since a user may throw one as a single payload.

Why the brand was rejected:

- **It gave one error class special treatment.** A boundary behaved
  differently depending on which class built an error, which the owner ruled
  out: code must never care who made an error.
- **It was forgeable.** The class was reachable through a wrapper's
  `constructor`, and sealing it would have given errors special protection,
  which the owner declined. A hand-made or tampered wrapper then needed a
  defensive read of `errors` in the boundary.
- **It broke with two copies of the package.** Each copy of `@sekhmet/vow`
  had its own brand, so a wrapper from the other copy was reported whole, and
  a payload in it could be reported twice.
- **It treated the symptom.** The root cause was bundling: `resolve` made a
  new object that hid the identities report-once needs. Unpacking that object
  afterwards fixed the effect, not the cause.

## 4. Whoever resolves a vow routes each dependent's throw (superseded)

_Superseded by
[decision 5](#5-a-single-throw-unchanged-several-as-an-aggregateerror-125)
on 2026-11-28 (#125): routing never shipped. Decided by the owner earlier the
same day, with the name `onDependentThrow` provisional._

The principle: no error gets special treatment. So the throws are never
bundled on their way to whoever handles them.

- **A per-throw handler on the resolver.** `vowWithResolver({
  onDependentThrow })` and `new Vow({ executor, onDependentThrow })` (a bare
  executor still works) take an `OnDependentThrow = (thrown: unknown) =>
  void`. `resolve` runs every dependent and hands the handler each throw, on
  its own, in order. Whatever the handler throws back is gathered, and
  `resolve` throws it at the end as one plain `AggregateError`.
- **Without a handler, the behavior from before #125 holds:** each throw is
  gathered, and `resolve` throws a plain `AggregateError` of them all (even
  for one throw), nested once per derived vow a throw passed through.
- **Derived vows inherit.** `map`, `andThen`, `zip`, `zipWith` and `all`
  build their vow with a forwarding handler. Each subscribes to its sources
  through one private helper that, when a source's dependent fires, records
  that source's handler before resolving the derived vow. So a derived vow's
  dependents' throws go to the handler of the vow whose dependent resolved it,
  through any depth of derivation: the source's for `map`, `zip` and `all`,
  and the chained vow's when an `andThen` step's vow resolves later. To make
  that handler readable, the `Pending` variant holds a `PendingVow` (`{
  subscribe, onDependentThrow }`) instead of the bare `subscribe`. A main
  view from `fromMini` shares the mini vow's variant, so it shares the
  handler too.
- **Panic's vows route to the boundary.** The vow `catchUnwind` hands back
  is made with a handler that reports each throw once, by identity; panic
  no longer unpacks anything. Code that resolves a vow on someone else's
  stack routes it with `onDependentThrow: (thrown) =>
  panics.catchUnwind(() => { throw thrown; })`.

Why: it removed the cause, not the symptom. Each throw kept its identity, so
report-once needed no help.

Why routing was dropped:

- **It added an option to vow,** plus the machinery to inherit it: a
  `PendingVow` in place of the bare `subscribe`, a `ThrowRoute`, and an
  `inherit` path through every combinator. Vow is meant to stay minimal.
- **It had a re-delivery bug.** A handler that threw back was called again
  once per derivation level: a derived vow gathered the throw-back, threw it
  out as an `AggregateError`, and its source routed that to the same handler.
  The fix needed still more machinery.

## 5. A single throw unchanged, several as an AggregateError (#125)

_Decided by the owner on 2026-11-28. The `AggregateError` is superseded by
[decision 9](#9-several-throws-are-one-panic-with-an-issue-cause-164) on
2026-12-03: several throws are now one `Panic (vow/DependentsThrew)`. The
single-throw rule and the trade-off below still hold._

- **`resolve` runs every dependent, then:** if none threw, it returns; if
  exactly one threw, it rethrows that value unchanged; if two or more threw,
  it throws a plain `AggregateError` of them, in order.
- **Derived vows follow the same rule at each level,** since each is resolved
  inside a dependent of its source. So a single throw anywhere in a chain
  surfaces unchanged at the top, and several throws at one level become one
  `AggregateError` that passes up as a single throw.
- **Vow stays minimal:** no handler option, no inheritance, no error class of
  its own. Panic's `report` stays plain: it deduplicates by identity and
  unpacks nothing.

The trade-off: four properties were wanted, and they can't all hold.

1. Every dependent runs, even after one throws.
2. Vow stays minimal.
3. No error is treated specially.
4. Report-once.

When several dependents throw in one `resolve`, one value has to carry them
out. That value is a new object, so unless a boundary looks inside it (special
treatment) or vow routes each throw elsewhere (not minimal), a panic inside it
that was already reported is reported again. Report-once is the property given
up, and only in that case: a single throw keeps its identity, and a panic that
several parts of the code hit at once may reasonably be reported more than
once, as long as that isn't confusing.

Still open (#105's second hole): a vow derived from a throwing dependent
(`map(vow, unwrap)` over a `Panicked`) stays `Pending`. The throw is reported
once, but the derived vow doesn't settle: the mapping threw before producing a
value, and a `Vow<U>` has no state for a failure in place of a `U`. Settling it
would take a vow whose value can carry the panic (a
`Vow<Outcome<U, E, unknown>>` built under a boundary; since #311 a
`Vow<Outcome<Result<U, E>>>`, [panic decision 8](panic.md#8-outcome-has-two-variants-okt-and-panickedp-311)), which is the
boundary-aware combinator #105 left open.

## 6. Vow has no unwrap (#110)

_Decided by the owner on 2026-11-28; recorded 2026-11-29._

- **`Vow` has no `expect…`/`unwrap…` set.** #110's enum-shape rule gives
  almost every enum one, and asks for each exception to be recorded with its
  reason. This is `Vow`'s.
- **A pending vow has no value to unwrap.** `unwrap` would have to panic on
  every vow that hasn't resolved yet, so it would read as a value accessor
  while really being a timing assertion.
- **A vow is read through what says how:** `poll()` for its state now, so
  sync work reads `vow.poll().expectReady(…)`, panicking with a message when
  it is still pending; `value()` for an `Option`; and `wait()` for a promise
  of the value.

## 7. Vow is an exotic enum, exempt from the variant names (#110)

_Decided by the owner on 2026-11-30._

- **The rule:** a variant's kind and constructor share one PascalCase name,
  and its accessor, predicates and unwraps carry that name
  (`.claude/skills/patterns/reference.md`, "A variant has one name"). By it, `Vow` would have
  a `Resolved(value)` constructor, a `Pending` constructor and a
  `resolved(vow)` accessor.
- **`Vow` is exotic: its constructors don't take one payload per variant.**
  A `Pending` vow holds a subscribe function, not a value anyone passes in,
  and it is only ever made together with the resolver that settles it
  (`vowWithResolver()`); a bare `Pending(subscribe)` would build a vow
  nothing can resolve. So `Pending` has no constructor of its own.
- **Its names stay:** `resolved(value)` builds a settled vow and
  `value(vow)` reads one as an `Option`. They read as the operations they
  are, and the variant-named `Resolved`/`resolved` pair would swap the
  meanings of two names every vow user already knows.

## 8. isPending returns a boolean (#244)

_Decided by the owner on 2026-11-30._

- **`isPending` returns a plain `boolean`, in mini and main.** It was a type
  guard for the `Pending` variant. `isResolved` and `isResolvedAnd` still
  narrow, and nothing else about `Vow` changes.
- **A vow resolves in place, so a narrowing to `Pending` goes stale.** Resolving
  inside `if (isPending(vow))` left the vow typed as pending, so a `match` with
  only a `Pending` arm type-checked and threw. `isResolved` is sound: a resolved
  vow never changes.
- **It makes `Vow` a sound exception** to "enums are immutable; slots change"
  ([enum 4](enum.md#4-enums-are-immutable-slots-change-98)): nothing narrows to
  the state a vow can leave. A slot's predicates return `boolean` for the same
  reason.
- **`Poll.isPending` stays a guard.** A `Poll` is an immutable snapshot, so
  `poll(vow)` is how to hold a pending state that can't change.

## 9. Several throws are one Panic with an issue cause (#164)

_Decided by the owner on 2026-12-03, superseding
[decision 5](#5-a-single-throw-unchanged-several-as-an-aggregateerror-125)'s
`AggregateError`; its single-throw rule stands._

- **`resolve` still rethrows a single throw unchanged,** keeping its identity,
  so a boundary still recognizes a payload it already reported.
- **Two or more throws are one `Panic (vow/DependentsThrew)`.** Its cause is an
  issue with the code `vow/DependentsThrew`, the stable message "Several
  dependents threw while a vow resolved.", and the value `DependentsThrewInfo` (`{ thrown }`): every
  throw, unchanged, in the order the dependents ran. The panic's message
  counts them ("2 dependents threw while a vow resolved."), so building it
  never reads a thrown value.
- **Derived vows nest as before:** several throws at one level become that
  level's panic, which passes up as a single throw, so a panic can hold
  another in its `thrown`.
- **Report-once is unchanged, and still gives way here.** A boundary reports
  vow's panic itself, once, instead of wrapping an `AggregateError` as a
  foreign throw. It never looks inside the issue's value for payloads it
  already reported: that would be the special-casing
  [decision 3](#3-dependents-throws-are-a-branded-dependentsthrew-superseded)
  rejected, and a panic that several parts of the code hit at once may still
  be reported again inside it.
- **There is no guard for it.** Code that cares reads the panic's cause by
  shape (`readIssue`, its `code()` and `value()`), as for any issue; one built
  by hand with the same code and shape reads the same.
- **The facts record is `DependentsThrewInfo`, exported** (owner, 2026-12-04:
  a fact record is named `<Code>Info`, and exported when the docs show
  reading it, as the concepts guide does).

Why: #164 decides that sekhmet only ever throws `Panic`s, and that a panic's
cause is an issue with a stable code and its facts. An `AggregateError` was
the one standard error class vow threw; it also made the report a
`Panic (Foreign)` wrapper that said nothing about where it came from.
