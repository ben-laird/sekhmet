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

## 3. `or` and `orElse` keep the receiver's `T` (#15)

_Decided by the owner on 2026-11-30._

- **`Option`'s and `Result`'s `or` and `orElse` stay exact:** the fallback
  holds the receiver's `T`. In main the receiver alone fixes it, so
  `None().or(Some(1))` is a type error (`T` is `never`). As in Rust, the
  caller annotates: `None<number>().or(Some(1))`. In mini, `or(None(),
  Some(1))` infers `T` from both arguments.
- **The reason:** a mismatch is an error at the call, instead of silently
  becoming a union.
- **The alternative was widening**, as in `or<T, U>(self: Option<T>, other:
  Option<U>): Option<T | U>`, in mini and main alike. It would spare the
  annotation, and let a mistaken fallback through as a `T | U` that only
  fails later, where the value is used.
- `Result`'s fallback may still change the error type: it replaces the error,
  so `F` takes `E`'s place and no union forms.

`@ts-expect-error` type tests in `option/main/mod.test.ts` and
`result/main/mod.test.ts` pin it. Effect's combinators follow the same rule
([effect, decision 5](effect.md#5-combinators-keep-types-exact-15-220)).
