---
id: D113
title: '`match` reads a union of one family as one enum (#316)'
status: accepted
date: 2026-12-13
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
aliases: ["enum#9"]
---

# D113: `match` reads a union of one family as one enum (#316)

_Decided by the owner on 2026-12-09, from
[#316](https://github.com/ben-laird/sekhmet/issues/316), found while
dogfooding `@sekhmet/nun`: `merge` over two `failFast` arms ends with
`Result<Ending, A> | Result<Ending, B>`, and `match` rejected that end._

- **The rule:** `match` takes a union of one enum family whose members
  disagree on their type parameters, and reads it as one enum:
  `Result<X, A> | Result<X, B>` matches as `Result<X, A | B>`, so the `Err`
  arm gets `A | B`. The arms are still checked for exhaustiveness: a missing
  arm or an extra one is a type error, as for one enum. The fix is in enum,
  not in `merge`: any such union hit it (a ternary of `Ok<A>` and `Err<B>`, an
  array of mixed `Result`s, two `Option`s), and folding the union in `merge`'s
  signature, or documenting an annotation, would have left the others failing.
- **The form:** a second overload of mini `match`, after the first, which is
  unchanged:
  `match<S extends Enum<SomeVariant>>(self: OneFamily<S>): <U>(arms: MatchArms<InferEnum<S>, U>) => U`.
  `InferEnum` distributes over the union, so the arms are read from every
  member. The first overload still takes one enum and generic receivers
  (`<S extends Result<T, E>>(r: S)`), which the second can't: there
  `InferEnum<S>` is deferred and the arms can't be read. A union fails the
  first overload (TypeScript infers `T` from one member and rejects the other)
  and reaches the second. The emitted JavaScript is unchanged.
- **One family means one set of kinds.** `OneFamily<S>` (exported from
  `@sekhmet/enum/core`) is `S` when every member has the same kinds and
  `never` otherwise, so `Result<X, A> | Option<B>` is rejected. A mini class
  is structurally its `Enum<Variants>`, so the type system can't tell two
  classes with the same kinds apart; such a union is accepted, and is sound,
  since `match` dispatches by kind.
- **Main.** Main `Enum`'s `match` method is unchanged, `match<U>(arms:
  MatchArms<T, U>): U`; gen-main builds it from the self-first overload alone
  (its rule since #316: when only some overloads take `self`, the method is
  built from those, and the mini function keeps them all). A union of main
  `Enum`s of one family already called it: TypeScript joins the members'
  signatures, intersecting their arms, so each arm's parameter is the union
  of the members' payloads, as mini's second overload gives. One difference
  remains, and it predates this decision: on a union of two families the
  method asks for every kind of both (the arms intersect), where mini's
  `match` rejects the union. It is sound at runtime, and closing it would
  take a `this`-inferred method, whose arms TypeScript can't infer a result
  from (a method inferring its receiver's variants and `U` in one call
  leaves `U` as `unknown`, in every form tried), so it is left as it is.
  `Option`, `Result` and the other enums have no `match` method.
- **Left alone:** `union` and `unionKinds` read the variant and don't
  dispatch by kind, so a union is rarely what they're given; `isolate`,
  `eliminate` and their assert, inspect and iter forms are type guards, and
  widening what they narrow to is the question decision 6 left open ("Known
  gap"), so it isn't decided here. Each enum's own functions (`isOk`, `map`)
  are not shaped like `match`.
- **Tests:** `exit.test.ts` beside mini `match` (unions of `Result`s and
  `Option`s, a ternary, exhaustiveness, the rejected cross-family union,
  generic receivers, `OneFamily`), core main's `mod.test.ts` (the method and
  mini's `match` on a union of main `Enum`s), and nun's
  `tests/merged-ends.test.ts` (a merged fail-fast end, unannotated).

_Implemented 2026-12-09 (#316)._
