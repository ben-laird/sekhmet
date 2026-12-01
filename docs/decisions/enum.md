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
- **Why the argument isn't just the second member:** a step whose own error
  nothing fixes (`parse = <T, E>(x: T): Result<T, E>`, or `new Effect(fn)` inline)
  made an open receiver's error `unknown`, which then accepted any error. The
  first member is what TypeScript infers for it instead: `never`.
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
  `NoInfer<E> | …`, the form first tried by hand, still infers `unknown` for a step
  nothing fixes, and one un-annotated arm's value wrongly.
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
  - In code generic over a union (`Result<T, E | NotFound>`, `Option<T | null>`),
    after one step that supplies only one part and one that supplies only the
    other, a step that leaves the type open is rejected:
    `result.and(step).and(Err(new NotFound())).and(Ok(1))`, where `step` fails with
    `E`, or `option.or(Some(t)).or(Some(null)).or(None())`. It holds in either order
    of the two, for a step with one open arm, and for `Effect`, in `and`, `andThen`,
    `or` and `orElse` alike. An annotation on the chain's result doesn't help, and
    causes it after one part, where a step before it left the type open or had all
    of it: `return result.and(Ok(1)).and(step).and(Ok(1))`, which compiles as a
    `const` that is then returned. Any of these helps in both: an annotation on
    what the open step is or returns (`(): Result<number, never> => Ok(1)`,
    `Ok<number, never>(1)`), naming the receiver's type
    (`and<number, E | NotFound>(Ok(1))`), or an annotation on the receiver it is
    called on.
  - TypeScript 5.8 and older don't infer a fresh literal, tuple or tagged object
    from an `or`'s receiver, so `mode.or(Some("off"))` on `"on" | "off"` is
    rejected there, where decision 3's form widened it to `string`.
  - A generic chain of about 100 steps or more is too deep for TypeScript (TS2321
    or TS2589), since each result's type holds the last one. From about 24 steps,
    a mismatch in such a chain is reported with a TS2321 beside it. Concrete
    chains aren't affected.
