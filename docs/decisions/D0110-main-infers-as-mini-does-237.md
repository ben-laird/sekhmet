---
id: D110
title: 'Main infers as mini does (#237)'
status: accepted
date: 2026-12-02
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
aliases: ["enum#6"]
---

# D110: Main infers as mini does (#237)

_Decided by the owner on 2026-12-01 (form X of #237's prototype). It supersedes
[decision 5](D0109-the-receiver-decides-237.md) and puts
[decision 3](D0107-main-s-and-andthen-or-and-orelse-infer-as-mini-s-do-15.md)'s rule
back in force, in a new form._

- **The rule:** main and mini behave the same except for the values they hand
  out (#281), and that covers types: a main call infers exactly what the mini
  call does. **Why:** Hyrum's law (any observable behavior will be depended on
  by someone), so a second set of inference rules is a second API; and the
  receiver deciding brought #285's wrong steps in generic code.
- **The form:** a joint method is mini's own signature with `self` moved to a
  typed `this`, and one signature, with no plain overload:
  `or<SelfT = T>(this: mini.Option<SelfT>, optionB: mini.Option<SelfT>): Option<SelfT>`,
  and for `Result`, whose `and` erases `T`,
  `and<U, SelfE = E, SelfT = unknown>(this: mini.Result<Erased<SelfT>, SelfE>, res: mini.Result<U, SelfE>): Result<U, SelfE>`.
  Every type parameter the receiver passes is the method's own, named `Self`
  and the class's name for it, defaulting to the class's (to `unknown` where
  mini erases it, since nothing infers it); the method's own come first, so an
  explicit type argument (`andThen<string>(…)`) means what it did, then the
  ones `joint` lists, then the rest.
- **Mini first.** A type parameter a mini function doesn't use is `Erased`, so
  a union of receivers may disagree on it: `Result`'s `and` erases `T`, its
  `or` erases `E`, and `Option`'s `and` erases `T`. Enum core exports
  `Erased`; the emitted JavaScript is unchanged. (A type-only `"~types"`
  member read through a `SelfResult` alias, so a narrowed receiver kept its
  class's types, was added here too and removed by
  [decision 7](D0111-a-narrowed-receiver-is-read-from-its-variant-237.md).)
- **What it removes:** `Decided` and `@sekhmet/enum/decided`, gen-main's
  `readers`, its erasure by variance and its plain overload.
- **Measured** (2026-12-01, TypeScript 6.0.3, #237's harness, on the merged
  form): of 44,173 sampled calls, main and mini differ in 6, each alike when
  checked alone, so from the order TypeScript checks in. Against the main
  before this decision, of 21,479 calls (9,143 of which compiled there), 1,192
  compile that didn't, 805 infer another type, and 648 stop, every one a union
  of receivers (`TS2684`).
- **What stops compiling:** a union of receivers whose callback would be handed
  different types, `(Result<string, E> | Result<number, E>).andThen((v) => …)`,
  and one that disagrees on the type a step shares; mini rejects them too. A
  covariant annotation is enough:
  `const r: Result<string | number, E> = u`. A union of effects that disagree on
  their input stops in `and` and `or`; annotate it with an input both accept,
  `Effect<A & B, T, E>`. What decision 5 rejected compiles
  again, joined as in mini: two literals of one primitive, `null` on a value
  type, a class the other structurally fits (the wider wins), and `any` or an
  empty `Map` spread to the result.
- **Ruled out: XC,** which kept a union of receivers taking such a callback, as
  main did before. It is the last exception where main does better than mini,
  and the parity rule has none.
- **Known limits, in both forms.** These hold for main and mini alike, so they
  are not differences between them:
  - **The nullable receiver of #285 is TypeScript's own bug,**
    [microsoft/TypeScript#65752](https://github.com/microsoft/TypeScript/issues/65752).
    With `r: Result<T | null, E>` (or `Effect<I, T | null, E>`), a wrong
    fallback compiles after a right one in one chain
    (`r.orElse(next).orElse(other)`, `r.or(next).or(other)`) or in two calls off
    `r`, and holds the other type at runtime. Main before this decision rejected
    the one-chain shape; mini accepted it. Annotating each step, or the
    function's result, as `Result<T | null, E>` doesn't catch it, so the remedy
    decision 5 gave ("annotate what the steps return") no longer works for
    these shapes. `typescript-65752.test.ts`, beside `Result`'s and `Effect`'s
    main, pins both, annotated.
  - **The opposite order crashes the checker.** `r.or(other)` then `r.or(next)`
    on such a receiver crashes TypeScript 5.8.3, 5.9.3, 6.0.2 and 6.0.3 ("Debug
    Failure. No error for last overload signature"), where the main before this
    decision reported TS2345 and mini already crashed. 7.0.2 reports the error.
    Checked by the coordinator on 5.4.5, 5.8.3, 5.9.3, 6.0.2, 6.0.3 and 7.0.2,
    and with Deno 2.9.8 (TypeScript 6.0.3).
- **Known gap: narrowed mini receivers.** _Changed by
  [decision 7](D0111-a-narrowed-receiver-is-read-from-its-variant-237.md): enum
  core's `isolate` and `eliminate` are no longer a gap, since a mini and a main
  receiver both read the variant they hold, and the known-gap test in
  `Result`'s `infers-as-mini.test.ts` is renamed ("a mini receiver that enum
  core narrowed infers as a main one does") and pins their agreement. Only the
  `…And` guards remain: mini's `isOkAnd` or `isErrAnd` on a main receiver
  leaks the variant's kind into the other type (after `isOkAnd(m, is1)`,
  `mini.andThen(m, (n) => mini.Ok(n))` is a `Result<1, 1 | "Ok">`, where on a
  mini receiver it is a `Result<1, 1>`), pinned by "a known gap: mini's …And
  guards narrow a main receiver apart from a mini one". Main's own
  `isOkAnd` and `isErrAnd` methods infer as mini's guards do on a mini
  receiver. What follows is the gap as it stood under decision 6._

  The parity holds for each receiver class, not across them. Enum core's
  `isolate` and `eliminate` narrowed a mini `Result` to a bare `Enum` that had
  lost `"~types"`, while a main `Result` kept its class; the `…And` type guards
  (`isOkAnd`, `isErrAnd`, `isSomeAnd`) narrow to the guarded class, which a
  main receiver intersects with its own. So the same call inferred differently
  on the two receivers (in either form):
  - after `eliminate(r, "Err")` on a `mini.Result<unknown, unknown>`,
    `mini.or(r, mini.Ok("s"))` stops compiling, where on a main receiver it is a
    `Result<unknown, never>`;
  - after `isolate(r, "Ok")`, a mini receiver's error is open and a main
    one's is kept, the opposite of `isOk`.

  The tests at first compared the forms on main receivers only. The known-gap
  test in `Result`'s `infers-as-mini.test.ts` then pinned both receivers. In the
  reviewer's sample (2026-12-01) the two receiver classes differ in 2,871 calls
  (`isolate` and `eliminate` 1,856, `isOkAnd` 422, `isErrAnd` 328, `isSomeAnd`
  256, and 9 `Effect` unions with an `any` input), and narrowing a union of
  receivers (by `isOk`, `isErr`, `isSome`, `isNone` or an `…And` guard) gives
  the two classes different types in 3,172 more. A fix that keeps the class
  through `isolate` and `eliminate` (`self is S & Enum<Isolate<InferEnum<S>, K>>`)
  was tried: it changes what core's guards narrow to (five type assertions in
  the repository's tests move, and `isolate` would no longer leave a mini
  receiver's error open), so it is left to the owner.
- **Mini regressions,** gone with `SelfResult` in decision 7. It changed what
  mini inferred: after `eliminate(r, "Err")` on a
  `mini.Result<unknown, unknown>`, `mini.or(r, mini.Ok("s"))` stopped compiling
  (the reviewer's sample: 252 calls stopped and 325 changed type), and mini
  rejected some calls on a union of receivers that it accepted unsoundly
  before, such as a union narrowed by `isOk` or `isErr` whose callback would be
  handed either type. `andThen` and `orElse` take the plain receiver again, and
  `and` and `or` differ from it only by `Erased`, which accepts more.

- **Not yet in this form (#237):** `Outcome`'s `and`, `andThen` and
  `andThenOk`; `Recovery`'s `orElse`, `andThen` and `when`, then deleting
  gen-main's `constrained`; the terminals (`unwrapOr`, `unwrapOrElse`); and
  #237's other methods. The other
  mini functions that take a plain receiver where a predicate can narrow it
  still infer it position by position.
- **Tests:** `infers-as-mini.test.ts` beside `Option`'s and `Result`'s main, and
  in effect's `tests/`, writes each joint method's calls through both forms and
  compiles only where they infer alike; `joint-methods.test.ts` pins what they
  accept and return.

_Implemented 2026-12-01 (#237)._

