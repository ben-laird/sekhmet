# Enum design

> The decision record for `@sekhmet/enum`, kept as project history. The user
> docs are the package's [README](../../packages/enum/README.md) and its
> [`docs/`](../../packages/enum/docs/) pages, and the API reference is on
> [JSR](https://jsr.io/@sekhmet/enum/doc).

`@sekhmet/enum` is the enum framework (`Enum`, `Split`, `match`, `isolate`)
and the enums built on it: `Option`, `Result`, `Either`, `FailureMode`,
`Latch`, `Poll`, `Ordering` and `ControlFlow`.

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

_Decided by the owner on 2026-11-30._

- **The rule:** `Option`'s and `Result`'s `and`, `andThen`, `or` and `orElse`
  infer their type parameters from the receiver and the argument together,
  in main as in mini. Main declares the receiver as a typed `this`, through
  gen-main's `constrained` list:
  `or<T>(this: Option<T>, optionB: mini.Option<T>): Option<T>`. So
  `None().or(Some(1))` is an `Option<number>` with no annotation, as in Rust.
- **A mismatch is still an error at the call:** `Some("a").or(Some(1))` and
  a `NotFound` step followed by a `Denied` one don't type-check.
- **Ruled out: widening to unions** (`or<T, U>(…): Option<T | U>`), since a
  mistaken fallback would become a `T | U` that only fails later, where the
  value is used.
- **Ruled out: keeping the receiver's types exact** (chosen earlier the same
  day, then reversed). Rust leaves the parameter open until something
  decides it, and main and mini disagreed.

Main takes on mini's inference, quirks included:

- **Literal types of one primitive do join.** TypeScript infers `"a" | "b"`
  from two string-literal candidates, so `Some<"a">("a").or(Some<"b">("b"))`
  is an `Option<"a" | "b">`, and two string-literal error codes join too.
  Distinct classes and object types don't.
- **A receiver narrowed by `isOk()` or `isErr()` infers through its variant.**
  After `isOk()`, `andThen` takes `E` from the `Ok` value's type when the
  next step can't fail; after `isErr()`, `or` takes `T` from the error's.
  Chain before narrowing.
- **A receiver that is a union of `Option`s or `Result`s** is rejected, where
  `andThen` and `orElse` sometimes resolved before.
- **An explicit type argument list names the receiver's parameters too,** and
  a subclass that overrides one of the four repeats its `this` parameter.
