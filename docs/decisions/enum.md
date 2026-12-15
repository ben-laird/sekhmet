# Enum design

> The decision record for `@sekhmet/enum`, kept as project history. The user
> docs are the package's [README](../../packages/enum/README.md) and its
> [`docs/`](../../packages/enum/docs/) pages, and the API reference is on
> [JSR](https://jsr.io/@sekhmet/enum/doc).

`@sekhmet/enum` is the enum framework (`Enum`, `Split`, `match`, `isolate`)
and the enums built on it: `Option`, `Result`, `Either`, `FailureMode`,
`Latch`, `Poll`, `Ordering` and `ControlFlow`. `OptionSlot` and `LatchSlot`
hold an `Option` or a `Latch` that can be replaced.

This record starts with the variant-name rule (#110). The decisions are
numbered in the order they were made. Later ones refine or replace earlier
ones; where they do, the earlier text stays, marked _superseded_ with a link
to its successor.

## 1. ControlFlow and Ordering keep Rust's names (#110)

_Decided by the owner on 2026-11-30._

- **The rule:** a variant's kind and constructor share one PascalCase name,
  its accessor is that name in camelCase, and its predicates and unwraps
  carry the name too (`.claude/skills/patterns/reference.md`, "A variant has one name").
- **`ControlFlow` is an exception.** Its accessors stay `breakValue` and
  `continueValue`, as Rust's `ControlFlow::break_value` and
  `ControlFlow::continue_value`. The rule's names, `break` and `continue`,
  are reserved words: a module can export them under those names, but no
  one could import them without a rename.
- **`Ordering` is an exception.** Its predicates stay `isLt`, `isLe`,
  `isEq`, `isNe`, `isGe` and `isGt`, as Rust's `Ordering::is_lt` and its
  siblings, rather than `isLess`, `isEqual` and `isGreater`. The
  comparisons read as comparisons, and `isLe`, `isNe` and `isGe` cover two
  variants each, which no single variant's name can say.
- **An enum that mirrors a Rust API keeps Rust's names**, and the exception
  names the API it mirrors here.

## 2. FailureMode's and Poll's names follow their variants (#110)

_Decided by the owner on 2026-11-30._

- **`FailureMode`'s unwraps and transforms take the variants' names:**
  `expectOpen`, `unwrapOpen`, `openOr`, `openOrElse`, `mapOpen` and
  `inspectOpen` become `expectFailedOpen`, `unwrapFailedOpen`,
  `failedOpenOr`, `failedOpenOrElse`, `mapFailedOpen` and
  `inspectFailedOpen`, and the same for `…Closed`. Its accessors were
  renamed to `failedOpen` and `failedClosed` the same day (#226).
- **`Poll` gains a `ready` accessor**, `Some` of what `Ready` holds, so it
  reads like every other enum. Its `mapOk` and `mapErr` keep their names:
  they map the `Ok` and `Err` of a `Result` inside `Ready`, as Rust's
  `Poll::map_ok` and `Poll::map_err` do.

## 3. Main's `and`, `andThen`, `or` and `orElse` infer as mini's do (#15)

_Decided by the owner on 2026-11-30. Superseded the same day by
[decision 5](#5-the-receiver-decides-237), then in force again from 2026-12-01
([decision 6](#6-main-infers-as-mini-does-237)):
main joins what mini joins. Its form is replaced there: the erased receiver,
`readers` and the plain overload are gone, and the receiver is mini's own. The
methods, the joining, the ruled-out unions and the costs of a typed `this`
still hold._

- **The rule:** a type parameter that both the receiver and the argument
  supply is inferred from the two together, in main as in mini. Main declares
  it as the method's own and the receiver as a typed `this`, through
  gen-main's `joint` list (`.claude/skills/patterns/reference.md`, "Joint type parameters"):
  `or<SelfT = T>(this: Option<SelfT>, optionB: mini.Option<SelfT>): Option<SelfT>`.
  So `None().or(Some(1))` is an `Option<number>` with no annotation, as in
  Rust.
- **Joint parameters:** `T` in `or` and `orElse`, and `E` in `Result`'s `and`
  and `andThen`. `Option`'s `and` and `andThen` share none with their
  argument, so their signatures stay plain, and they already infer as mini's.
- **A mismatch is still an error at the call:** `Some("a").or(Some(1))`, and a
  step that fails with one class followed by one that fails with an unrelated
  one, don't type-check. What TypeScript can join, it joins, as in mini: two
  literals of one primitive (so two string-literal errors become a union),
  `null` or `undefined` with anything, and two classes where one structurally
  fits the other (`class Missing extends Error {}` holds any `Error`
  subclass), which become the wider one. `or` and `orElse` join the values of
  a `Some` or an `Ok` the same way.
- **Ruled out: widening to unions** (`or<T, U>(…): Option<T | U>`), since a
  mistaken fallback would become a `T | U` that only fails later, where the
  value is used.
- **Ruled out: keeping the receiver's types exact** (chosen earlier the same
  day, then reversed). Rust leaves the parameter open until something
  decides it, and main and mini disagreed.
- **The joint parameters come last and default to the class's,** so an
  explicit type argument (`andThen<string>(…)`) means what it did.
- **The receiver erases the other parameters** (`Result<unknown, SelfE>`), so a
  union of `Result`s, such as a helper's `Ok` and `Err` arms, chains as it does
  in mini. Arms that disagree on the joint parameter itself are a mismatch.
- **`Result` infers `T` through `ok()` and `E` through `err()`** (`readers`).
  From the class, a `Result` narrowed by `isOk()` would take `E` from the `Ok`
  value's type, as mini's still does.
- **The cost:** a subclass that overrides a joint method repeats its
  signature, and a joint method pulled off its receiver
  (`const { or } = option`) can no longer be called or assigned to a typed
  function. `ReturnType<Option<number>["or"]>` is an `Option<unknown>`.
- **A subclass must not narrow a reader.** One that overrides `err()` to return
  fewer error types than the `Result` holds makes a joint method infer an `E`
  the value may not have. The type checker doesn't catch it.

## 4. Enums are immutable; slots change (#98)

_Decided by the owner on 2026-11-30._

- **The rule:** an enum value never changes, and a **slot** holds one and
  replaces it. `Option<out T>` and `Latch<out A, out I>` lose every in-place
  function and stay covariant; `OptionSlot<in out T>` and
  `LatchSlot<in out A, in out I>` have them. A clean break, with no aliases.
- **What it closes.** An in-place writer on a covariant type was unsound twice,
  with no cast: a widened view wrote the wrong type, and a narrowing went stale
  when a helper switched the value. A slot refuses the widening, its predicates
  are booleans, and `state()` hands out a snapshot no later write changes.
- **A shared value is safe too:** `find().getOrInsert(7)`, where `find` returns
  a shared `None`, made the next `find()` return 7. A slot replaces what it
  holds and never writes to it.
- **One slot class per enum that benefits.** A generic `Slot<V>` is ruled out:
  every slot would carry every enum's methods, `Slot` would depend on `Option`
  and `Latch`, and a slot of a main enum isn't a slot of a mini one. There is no
  `ResultSlot`, since Rust's `Result` has no method that writes a variant.
- **Invariance needs a field, not only `in out`.** TypeScript doesn't check a
  variance annotation between a subclass and its base, so with `in out` alone a
  main `OptionSlot<string>` fit a mini `OptionSlot<unknown>`. The params'
  `accepts`, never called, takes each type parameter as an input. It is
  required: while it was optional, a `Struct<{ state: Option<unknown> }>` view,
  which drops it, fit a mini `OptionSlot<unknown>` again. Every slot shares one
  function, so two slots compare by what they hold.
- **Ruled out: making `Option` itself invariant.** It cost 134 type errors
  across 10 packages and left stale narrowing open.
- **`Latch` stays an enum of its own,** distinct in meaning from `Either`: where
  something that switches stands, and what a `LatchSlot` hands out.
- **Return types:** a `LatchSlot` function that returned the latch it was given
  returns the slot it is given. `take`, `replace` and the `…Replace` functions
  return what the slot held, with no copy taken, since it can't change. In mini
  that is the very `Option` or `Latch`.
- **Compare snapshots by content.** Main wraps a mini value as main on each
  read, as main `Issue.state()` does, and a write puts a mini value in the slot.
  So in main, `slot.state() === slot.state()` is false, except while the slot
  holds a main value it was built from.
- **Accepted: the method view.** A hand-written structural type with a wider
  method parameter (`{ insert(value: unknown): unknown }`, or a `Struct` whose
  params declare `accepts` as a method) accepts a slot. TypeScript makes that
  trade everywhere, so it is documented and not closed (owner, 2026-11-21).
  Writing to a slot's params through `getStructParams` bypasses it too, as it
  does any `Struct`.
- **Exceptions.** `Vow` changes in place, once, from pending to resolved: only
  its resolver writes, so widening is safe, and `isResolved`'s narrowing never
  goes stale. `isPending` returns a `boolean`, since a narrowing to pending
  would ([vow 8](vow.md#8-ispending-returns-a-boolean-244)). Effect's `FiberState` and `SchedulerState` still change in
  place ([#209](https://github.com/ben-laird/sekhmet/issues/209)).

## 5. The receiver decides (#237)

_Decided by the owner on 2026-11-30. It superseded the joining in
[decision 3](#3-mains-and-andthen-or-and-orelse-infer-as-minis-do-15).
**Superseded on 2026-12-01** by
[decision 6](#6-main-infers-as-mini-does-237):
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
  ([below](#what-the-first-member-is-for-279)). _Corrected 2026-12-01 (#279):_ the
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
[decision 6](#6-main-infers-as-mini-does-237):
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

## 6. Main infers as mini does (#237)

_Decided by the owner on 2026-12-01 (form X of #237's prototype). It supersedes
[decision 5](#5-the-receiver-decides-237) and puts
[decision 3](#3-mains-and-andthen-or-and-orelse-infer-as-minis-do-15)'s rule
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
  [decision 7](#7-a-narrowed-receiver-is-read-from-its-variant-237).)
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
  [decision 7](#7-a-narrowed-receiver-is-read-from-its-variant-237): enum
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

## 7. A narrowed receiver is read from its variant (#237)

_Decided by the owner on 2026-12-02. It removes part of
[decision 6](#6-main-infers-as-mini-does-237)'s "Mini first"._

- **The rule:** no member exists only for the compiler. A type describes the
  values a program holds at runtime, and `Result`'s `"~types"` was declared on
  the class with no value ever having it (editors still listed it in
  completions). It and the `SelfResult` alias built on it, with enum core's
  `Weak`, are deleted; `and`, `andThen`, `or` and `orElse` take
  `self: Result<T, E>` again (with `Erased` where decision 6 put it), and
  gen-main reads the plain receiver only.
- **What it costs:** a receiver a predicate narrowed to one variant is read
  position by position from that variant, in mini and main alike, and so is
  one `isOkAnd` or `isErrAnd` narrowed. With `found` and `missed` each a
  `Result<number, NotFound>`:
  - **After `isOk`,** the `Ok` value's type is taken for the error too. Any
    error a next step names is rejected, even the receiver's own
    (`found.and(Err(new NotFound()))`: TS2345, `Result<never, NotFound>` isn't
    a `Result<never, number>`), though the `Ok` has no error, and
    `found.andThen((n) => Ok(String(n)))` is a `Result<string, number>`.
  - **After `isErr`,** the error's type is taken for the value. Any value a
    fallback names is rejected, even the usual default of the receiver's own
    type: `missed.or(Ok(0))`, `missed.orElse(() => Ok(0))`, and in mini
    `or(missed, Ok(0))`. A next step of its own error still follows
    (`missed.andThen(() => Err(new NotFound()))` is a
    `Result<never, NotFound>`).
  - **In generic code,** `isOk(first) ? and(first, next) : undefined` never
    compiles, even when `next: Result<U, E>` shares `first`'s `E`: the
    narrowed `T` is taken for `E`.

  This is accepted. It is pinned in `receivers.test.ts` (mini),
  `joint-methods.test.ts` (main) and `infers-as-mini.test.ts` (both forms
  reject alike). Two ways past it, each in both forms:
  - **Name the types.** Mini's functions take theirs as `<T, E, U>` (`and`,
    `andThen`) or `<T, E, F>` (`or`, `orElse`), main's methods the method's own
    first, then the receiver's: `and<U, SelfE>`, `andThen<U, SelfE>`,
    `or<F, SelfT>`, `orElse<F, SelfT>`. After `isOk`:
    `and<number, NotFound, never>(found, Err(new NotFound()))` in mini,
    `found.and<never, NotFound>(Err(new NotFound()))` in main. After `isErr`:
    `or<number, NotFound, never>(missed, Ok(0))` in mini,
    `missed.or<never, number>(Ok(0))` in main. In generic code:
    `and<T, E, U>(first, next)` in mini, `first.and<U, E>(next)` in main.
  - **Annotate the receiver back to the whole `Result`:**
    `const whole: Result<number, NotFound> = found;`, then `and(whole, …)` or
    `whole.and(…)`. A `Result` isn't a union, so the assignment doesn't narrow.
- **What breaks, checked on released main** (enum 0.13.2, main at 12c5ff51, by
  probe, 2026-12-02): only main's methods. Mini rejected every call above
  there already. On a main receiver these compiled there and are now
  rejected: after `isOk`, `and` and `andThen` to any error (another or its
  own); after `isErr`, `or(Ok(0))`, `orElse(() => Ok(0))` and
  `orElse((e) => Ok(e.id))`; after `isOkAnd`, `andThen` to any error; after
  `isErrAnd`, `or(Ok(0))` and `orElse` to a value; and generic
  `first.isOk() ? first.and(next) : undefined`. Main read `E` through `err()`
  and `T` through `ok()` there (gen-main's `readers`, real members), so after
  `found.isOk()`, `found.andThen((n) => Ok(String(n)))` was a
  `Result<string, never>`; it is now a `Result<string, number>`. Main now
  infers what mini does. A fallback of another value after `isOk`
  (`found.or(Ok("a"))`) and another error after `isErr`
  (`missed.and(Err(new Denied()))`) were rejected there too, rightly.
- **What it closes:** enum core's `isolate` and `eliminate` now narrow a mini
  and a main receiver to types that infer alike, so that half of decision 6's
  known gap is gone. Mini's `…And` guards still narrow a main receiver apart
  from a mini one (decision 6, "Known gap").
- **Kept:** `Erased`, so a union of receivers may disagree on a type the
  function doesn't use (`Result`'s `and` and `or`, `Option`'s `and`); without
  it those unions are rejected.
- **Under review separately:** how a predicate narrows a receiver at all.

_Implemented 2026-12-02 (#237)._

## 8. Unwraps and assert guards panic with an issue as the cause (#164)

_Decided by the owner on 2026-12-03, as part of step 4 of
[#164](https://github.com/ben-laird/sekhmet/issues/164): Sekhmet only ever
throws `Panic`s, and its own panics pass an issue as the cause._

- **The rule:** `assertIsolated`, `assertAnyIsolated`, `assertEliminated` and
  `assertAllEliminated` throw a `Panic` (from `@sekhmet/primordials/panic`,
  which `@sekhmet/panic` re-exports) through issue's `raiseToPanic`, where
  they threw a plain `Error` whose cause was the enum. Every unwrap and
  `expect…` goes through them, in every enum here (and `Outcome`'s, in
  `@sekhmet/panic`), so they all do.
- **The message stays:** the caller's `expect` message, or the default each
  one had (`Option unwrap failed!`, `Enum should be Some, but it was None`).
  `raiseToPanic` takes it in place of the issue's.
- **The cause is an issue with a stable code,** which also names the panic
  (`Panic (enum/UnexpectedVariant)`):
  - **`enum/UnexpectedVariant`,** from the isolating guards and so from every
    unwrap: the enum is none of the kinds required. Its value is
    `{ expected, actual, cause }`, the kinds required as an array (one for
    `assertIsolated`, the set's in order for `assertAnyIsolated`), the enum
    itself, and its payload. Its message: `Expected Some, found None.`
  - **`enum/ForbiddenVariant`,** from the eliminating guards: the enum is one
    of the kinds ruled out. Its value is `{ forbidden, actual, cause }`. Its
    message: `Expected anything but None, found None.`
  - **The payload found is the `cause` (owner, 2026-12-03):** when the variant
    found holds a payload (an `Err`'s error, a `Left`'s value, a `Some`'s
    value), the facts carry it as `cause`; a variant with none (`None`,
    `Pending`) leaves the key out. `render` follows a value's `cause`, so
    `unwrap(Err(someIssue))`'s report goes on to `caused by` that issue.
  - **The message convention (owner, 2026-12-03):** an issue's message is
    stable, neutral wording with no runtime values; the panic's message is the
    caller's or the default. Enum's two messages name only variant kinds (the
    kinds required or ruled out, joined with `or`, and the kind found),
    which come from the enum's type, never a payload, so they count as stable
    wording.
  - The facts' types aren't exported _(reversed 2026-12-04, owner, #164's
    wave-2 review: a fact record is `<Code>Info`, exported when callers read
    it, so they are `UnexpectedVariantInfo` and `ForbiddenVariantInfo`,
    exported from `@sekhmet/enum/core`, since the guides show reading them)_,
    and tests and callers recognize the cause by its shape, not `instanceof`
    (issue decision 27): `readIssue`, then `code()` and `value()`.
- **Why the names:** they follow the glossary's isolate and eliminate. A
  variant that isn't one of those isolated is unexpected; one of those
  eliminated is forbidden. Codes are `<package>/<PascalCase>`.
- **Accepted cost:** enum depends on `@sekhmet/issue`, which depends only on
  primordials, so there's no cycle; a breaking issue release forces an enum
  release. Code that read the enum from `error.cause` reads
  `value(cause).actual` instead (and its payload, `value(cause).cause`), and `instanceof Error` still holds, since a
  `Panic` is an `Error`.

_Implemented 2026-12-03 (#164)._

## 9. `match` reads a union of one family as one enum (#316)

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
