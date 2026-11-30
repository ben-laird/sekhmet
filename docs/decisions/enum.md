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
  carry the name too (`.claude/patterns.md`, "A variant has one name").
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
[decision 5](#5-the-receiver-decides-237): the receiver's type is kept, so
nothing joins. The methods, the typed `this`, `readers` and the costs listed
last still hold._

- **The rule:** a type parameter that both the receiver and the argument
  supply is inferred from the two together, in main as in mini. Main declares
  it as the method's own and the receiver as a typed `this`, through
  gen-main's `joint` list (`.claude/patterns.md`, "Joint type parameters"):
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

_Decided by the owner on 2026-11-30. It supersedes the joining in
[decision 3](#3-mains-and-andthen-or-and-orelse-infer-as-minis-do-15)._

- **The rule:** a call never produces a union, or a wider type, that the
  receiver didn't already have. Main's `and`, `andThen`, `or` and `orElse` keep
  the receiver's type, and take the argument's only where the receiver leaves
  it open (`never`): `Ok(1).andThen(() => Err("bad"))` is still a
  `Result<never, string>`, and `None().or(Some(1))` an `Option<number>`.
- **Why:** inferring from the two together let a fallback damage a good type.
  `counts.or(Some(new Map()))` made an `Option<Map<any, any>>`, a fallback's
  `{ a: 1 }` dropped an optional field, a misspelled literal became one more
  member of a union, and `null` widened a value silently.
- **The form:** `or<SelfT = T, ArgT = SelfT>(this: Option<SelfT>, optionB:
  mini.Option<Accepted<SelfT, ArgT>>): Option<Decided<SelfT, ArgT>>`.
  `Decided<Self, Arg>` is `[Self] extends [never] ? Arg : Self`, and
  `Accepted<Self, Arg>`, the same type, is
  `Decided<Self, Self> | Decided<Self, Arg>`. TypeScript infers `SelfT` from the
  receiver, and gives a candidate it finds inside a conditional type's branch a
  lower priority.
- **Why `Accepted` is a union:** with `Decided<SelfE, ArgE>` alone as the
  argument's type, a step whose own error nothing fixes
  (`parse = <T, E>(x: T): Result<T, E>`, or `new Effect(fn)` inline) made an open
  receiver's error `unknown`, which then accepted any error. The union's first
  member is what TypeScript infers for it instead: `never`.
- **Other spellings of it:** `NoInfer<SelfE> | Decided<SelfE, ArgE>` infers the
  same, but is printed in every hover and error message of an object type
  (`NotFound | NoInfer<NotFound>`). `NoInfer<E> | …`, with the class's `E`, the
  form first tried by hand, still infers `unknown` there, and one un-annotated
  arm's value wrongly. A bare `SelfE | …` lets the argument widen `SelfE`.
- **Terminals aren't covered.** A callback that returns the bare type
  (`unwrapOrElse`) needs another form, which #237 adds.
- **Where the types live:** `@sekhmet/enum/decided`, exported because main's
  public signatures name them. Every package with a joint method depends on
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
  - A generic chain of about 100 steps or more is too deep for TypeScript (TS2321
    or TS2589), since each result's type holds the last one. Concrete chains
    aren't affected.
  - A generic step passed by name to an open receiver (`Ok(1).andThen(parse)`)
    still infers `unknown`, as it did before.
  - Checking takes exponential time in a generic chain that alternates
    un-annotated `andThen((t) => Ok(t))` and `orElse((e) => Err(e))`, since each
    result's type names the last one twice: 0.7s at 36 steps, 1.7s at 40, 5.7s
    at 44, 22s at 48 (constant under decision 3's form). A chain whose steps
    are declared functions, or whose types are concrete, isn't affected. An
    annotated `const` part way through one resets it.
