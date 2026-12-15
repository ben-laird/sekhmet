---
id: D109
title: 'The receiver decides (#237)'
status: accepted
date: 2026-11-30
decision-makers: []
scope: enum
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["enum#5"]
---

# D109: The receiver decides (#237)

_Decided by the owner on 2026-11-30. It superseded the joining in
[decision 3](D0107-main-s-and-andthen-or-and-orelse-infer-as-mini-s-do-15.md).
**Superseded on 2026-12-01** by
[decision 6](D0110-main-infers-as-mini-does-237.md):
main infers as mini does, because of Hyrum's law and the parity rule (main and
mini behave the same except for the values they hand out, #281, types
included), and because this form brought #285's wrong steps. `Decided` is
deleted. The text below records the form and its evidence as they were._

- **The rule:** a call never produces a union, or a wider type, that the
  receiver didn't already have. Main's `and`, `andThen`, `or` and `orElse` keep
  the receiver's type, and take the argument's only where the receiver leaves
  it open (`never`): `Ok(1).andThen(() => Err("bad"))` is still a
  `Result<never, string>`, and `None().or(Some(1))` an `Option<number>`.
- **The stated exception:** `Recovery`'s `when` fails with `E | F`. The rule is
  that a call never infers a union out of types that should agree. `when`'s
  `otherwise` adds a failure of its own and shares none with the receiver, so
  either can come out. _Decided by the owner, 2026-11-30._
- **Why:** inferring from the two together let a fallback damage a good type.
  `counts.or(Some(new Map()))` made an `Option<Map<any, any>>`, a fallback's
  `{ a: 1 }` dropped an optional field, a misspelled literal became one more
  member of a union, and `null` widened a value silently.
- **The form:** `or<SelfT = T, ArgT = SelfT, Nothing extends never = never>(this:
  Option<SelfT>, optionB: mini.Option<SelfT | Nothing> |
  mini.Option<Decided<SelfT, ArgT>>): Option<Decided<SelfT, ArgT>>`, where
  `Decided<Self, Arg>` means `[Self] extends [never] ? Arg : Self`, spelled so
  that generic code can use it (below).
- **Why the argument isn't just the second member:** generic chains whose
  results fit together and don't nest
  ([below](D0109-the-receiver-decides-237.md#what-the-first-member-is-for-279)). _Corrected 2026-12-01 (#279):_ the
  first reason was that a step whose own error nothing fixes
  (`parse = <T, E>(x: T): Result<T, E>`, or `new Effect(fn)` inline) made an open
  receiver's error `unknown`, which then accepted any error. Since #273 it is
  `never` without the first member too.
- **Why the union is outside the enum:** it accepts the same values as
  `mini.Option<SelfT | Nothing | Decided<SelfT, ArgT>>` but doesn't infer the
  same. Through a union inside, TypeScript infers a declared union member by
  member and then picks one, so an open receiver rejected a step that returns
  `Result<U, NotFound | Denied>`, and kept only `Missing` of
  `Missing | Timeout`.
- **Why `Nothing`:** a lone bare `SelfE` is inferred from the argument too, so the
  argument could widen it. TypeScript infers two bare parameters in a union only
  as a last resort, and `Nothing` is a second one that is always `never`.
- **The cost:** one more type parameter in every hover, last, so no explicit type
  argument moves, and on an open receiver the argument is shown as a union
  (`Result<string, A | B> | Result<string, never>`). On any other receiver its
  members are the same type and show as one.
- **Other spellings:** `Decided<SelfE, ArgE | SelfE>`, with no `Nothing`, infers the
  same, but takes exponential time on a generic chain that alternates
  `andThen((t) => Ok(t))` and `orElse((e) => Err(e))` (5.8s at 44 steps), since
  each result's type names the last one twice, and prints a union alias
  expanded. `NoInfer<SelfE> | …` is printed in every hover and error message of
  an object type (`NotFound | NoInfer<NotFound>`). The class's own
  `NoInfer<E> | …`, the form first tried by hand, infers one un-annotated arm's
  value wrongly. It inferred `unknown` for a step nothing fixes too, until #273
  _(corrected 2026-12-01)_.
- **Why `Decided` isn't spelled as it reads:** while `Self` is generic
  TypeScript leaves the plain conditional deferred, and assigns a type to it
  only if it fits both arms. `Decided<E, never>` is always `E`, but nothing fit
  its `never` arm, so in generic code a chain whose first step is declared
  `Result<T, never>` rejected a `Result<T, E>` after it. The type is the same for
  every `Self` and `Arg`, spelled
  `[Self, 0] extends [never, 0] ? ([Self] extends [unknown] ? { either: Self | Arg }[[Self] extends [unknown] ? "either" : never] : Arg) : Self`:
  - **`Self | Arg`** is `Arg` where `Self` is `never`, and takes a generic `Self`
    whatever `Arg` is.
  - **`[Self, 0]`, not `[Self]`:** in the arm of `[Self] extends [never]` TypeScript
    substitutes `Self & never` for `Self`, which is then inferred from the
    argument and widens, and refuses a member of a generic union.
  - **The index** is resolved once `Self` is known, and until then is nowhere
    TypeScript infers from. A plain `Self | Arg` there rebuilds a named union, so
    hovers print its members for its name.
  - **The `Arg` arm** is never taken. It is where the argument is inferred, as in
    the plain form.
  - **Ruled out:** testing `Arg` first (`[Arg] extends [never] ? Self : …`) defers
    while `Arg` is generic, so an open receiver rejects a generic step it took
    before (the retry test in `tests/e2e/` stops compiling). `Self | (…)` outside
    the conditional lets the argument widen the receiver. The same form with a
    plain `Self | Arg` and no index is shorter, but loses the names of unions with
    `null` or `undefined` in hovers, and changes what some generic code infers.

  _Implemented 2026-11-30 (#237)._

- **Terminals aren't covered.** A callback that returns the bare type
  (`unwrapOrElse`) needs another form, which #237 adds.
- **Where `Decided` lives:** `@sekhmet/enum/decided`, exported because main's
  public signatures name it. Every package with a joint method depends on
  enum already. `@sekhmet/primordials` was ruled out: a new minor of it would
  load a second copy beside the one other packages pin, and a `Struct`'s key is
  a symbol, so values of the two wouldn't fit each other.
- **Stricter than mini, and than decision 3's main.** These stop compiling:
  two literals of one primitive, `null` or `undefined` on a value type, an
  argument of a class the receiver's structurally fits (the other order still
  compiles, and keeps the receiver's), a misspelled literal, an argument typed
  `unknown`, and a fallback that only an annotation on the result would widen
  for. `or<number | null>(…)`, or an annotation on the receiver, widens.
- **An `any` argument** no longer makes the result `any`: the receiver's type is
  kept, and the `any` is taken only where the receiver is open.
- **An argument's own arms are its own business:** a step whose two returns
  are `Err("a" as const)` and `Err("b" as const)` supplies `"a" | "b"` to an
  open receiver.
- **Known limits.**
  - In code generic over the parameter an inferred type shows `Decided<E, E>`,
    though it is assignable to `E` both ways.
  - A generic step passed by name to an open receiver (`Ok(1).andThen(parse)`)
    still infers `unknown`, as it did before.
  - TypeScript 5.8 and older don't infer a fresh literal, tuple or tagged object
    from an `or`'s receiver, so `mode.or(Some("off"))` on `"on" | "off"` is
    rejected there, where decision 3's form widened it to `string`.
  - A generic chain of 98 or more declared steps (ones whose own type names the
    parameter, such as `(value: T) => Result<T, E>` or `Some(value)`) is too deep for
    TypeScript (TS2321 or TS2589), since each result's type holds the last one.
    From about 24, a mismatch in such a chain can be reported with a TS2321 beside
    it. Steps that leave the type open (`Ok(value)`) don't nest: 400 compile.
    Concrete chains aren't affected.

### What the first member is for (#279)

_Decided by the owner, 2026-12-01: the two-member form stays. What each form
does was measured on TypeScript 6.0.3, 5.9.3 and 5.8.3. **Superseded the same
day** with decision 5, by
[decision 6](D0110-main-infers-as-mini-does-237.md):
no argument has two members now. A chain of open steps stays flat there as in
mini, and an open step's result goes where a declared one's does, so what the
first member was for holds without it. The measurements stay as evidence._

The first member, `mini.Option<SelfT | Nothing>`, is for code generic over the
parameter whose results aren't annotated. An **open** step there is one that
leaves the type to the receiver (`Ok(t)` after a `Result<T, E>`), and a
**declared** step one whose own type names it (`(value: T) => Result<T, E>`).
With the first member:

- **A chain of open steps stays flat.** Its type is `Result<T, Decided<E, E>>`,
  however many there are. A declared step still adds a level each.
- **An open step's result goes where a declared one's does.** Both are a
  `Result<T, Decided<E, E>>` after one step, and after more each is assignable to
  the other, so a variable can be reassigned from one to the other, chained in a
  loop, pushed to an array of the other, taken through a ternary to another
  step, or accumulated by `reduce`.

Two ways to drop it were ruled out. Neither changes the type of a concrete call:

- **The second member alone** (`mini.Option<Decided<SelfT, ArgT>>`, with
  `ArgT = SelfT`): an open step names its receiver's type twice, so the type
  doubles at each one (`Decided<Decided<E, E>, Decided<E, E>>`). 44 alternating
  `andThen((t) => Ok(t))` and `orElse((e) => Err(e))` take 6.7s to check on
  6.0.3, where today's take about 10ms, and 16 open steps whose type is exported
  without an annotation are too long to declare (TS7056).
- **The same with `ArgT = never`:** no doubling (76ms), but an open step is a
  `Decided<E, never>`, which a declared one's `Decided<E, E>` isn't assignable
  to. Each use of the two together above then needs an annotation.

What staying gives up: about 1,244 of the sampled generic or mixed main and mini
calls would compile with either (#279's count).

**A known bug: in un-annotated generic code, a wrong step can compile after a
right one** ([#285](https://github.com/ben-laird/sekhmet/issues/285)). With
`kept = result.orElse((e) => Err(e))`, after `kept.orElse(next)`, whose `next`
returns a `Result<T, E>`, TypeScript can accept `kept.orElse(other)`, whose `other`
returns a `Result<U, E>`. The second's result is then typed as holding a `T` once
`T` is known, and holds a `U` at runtime. The two forms above reject it.

- **Where:** `and`, `andThen`, `or` and `orElse` of `Result` and `Effect`, for the
  value and the error alike, on a value that an earlier step returned, open or
  declared. The right step may be in another of these methods, or on another
  value of `kept`'s type, in the same function or in another method of a
  class whose type parameters they are.
- **Without an earlier step too,** on a receiver of a union: with a
  `Result<T | null, E>` or a `Result<T, E | NotFound>`, `r.orElse(next)` and
  `r.orElse(other)`, or the same with `andThen`.
- **An `Option` of a bare type parameter,** `Option<T>` or `Option<T | null>`,
  rejects it. One that holds a `Result` doesn't:
  `options.map((result) => result.orElse((e) => Err(e)))`, then `or` or `orElse` on
  it. Here the two forms above accept it as well.
- **It depends on the order** TypeScript checks in, which isn't always the
  source's: a function with no result type that returns `first` before `second` has
  it checked first. Checked before the right step, a wrong one is rejected. So is
  one alone, both in one chain, one straight on a `Result<T, E>`, one of a concrete
  type, and one in another generic function.
- **An annotation catches it:** `kept`, what the second step gives, or the
  function's result where it holds that, as a `Result<T, E>`. A result of `unknown`
  doesn't.
- **Since #250,** for a step after another: 05c8cb79, before it, rejects it, and
  2097e2e0, after it and before #273, accepts it. 05c8cb79 rejects it for an
  `Option` of a `Result` too, and accepts it on a receiver of a union.
- **The cause is in TypeScript** (the same in 5.8.3 to 7.0.2). Its cache of what
  is assignable takes `Result<U, E>` for `Result<T, E>` when both are compared
  with one type that has a bare type parameter (`E`) beside another argument. No
  sekhmet code is needed: where a `Result<T, E>` was assigned to a variable of
  type `Result<T | null, E>`, a `Result<U, E>` is too. Today's form compares both
  calls' steps with the same first member, so the cache answers for the second.
  In the other forms the type compared with holds the second call's own `U`, except
  in an `Option` of a `Result`.

_Decided by the owner, 2026-12-01: today's form is kept, knowing of this, because
the `never` form stops ordinary generic code from compiling. #285 tracks looking
for a form that avoids both._ `known-bug.test.ts`, beside `Result`'s main and
`Effect`'s, pins the steps after an open one: it stops compiling once they are
rejected, and is then deleted.

The `receiver-decides.test.ts` files of `Option`, `Result` and `Effect` pin what
each part of the argument is for: the first member (flat chains, and the uses of
two results, in every joint method), the union outside the enum (declared unions
on an open receiver) and `Nothing` (a receiver's type kept). Before #279 they
pinned only the last two: both forms above passed them.

_Since decision 6 (2026-12-01): the kept and nested cases of #285 are rejected,
so `known-bug.test.ts` is deleted. The nullable receiver is TypeScript's own bug
(microsoft/TypeScript#65752), which mini has too; `typescript-65752.test.ts`
beside `Result`'s main pins it. The `receiver-decides.test.ts` files are now
`joint-methods.test.ts`, without the tests of this decision's rule._

