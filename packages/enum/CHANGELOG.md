# Changelog

All notable changes to this Package are documented in this file. The
format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this Package adheres to [Semantic Versioning](https://semver.org/).

## [0.16.0] - 2026-12-15

### Added

- match takes a union of one enum family whose members disagree on their type parameters, and reads it as one enum: match(r)({ Ok, Err }) on a Result<X, A> | Result<X, B> types the Err arm's error as A | B, where it was a type error. One family means one set of kinds: a union of a Result and an Option is still rejected. New type: OneFamily<S>, which is S for one enum or a union of one family and never otherwise. Matching one enum, and generic receivers, are unchanged. (#316)

## [0.15.0] - 2026-12-04

### Added

- Export the facts of enum's two issues as `UnexpectedVariantInfo` (`{ expected, actual, cause? }`, the value of an `enum/UnexpectedVariant` issue) and `ForbiddenVariantInfo` (`{ forbidden, actual, cause? }`, of an `enum/ForbiddenVariant` issue), from `@sekhmet/enum/core`, `@sekhmet/enum/core/mini`, `…/mini/isolate` and `…/mini/eliminate`, so code that reads a failed unwrap's cause with `readIssue` can name the type it reads. (#164)

### Changed

- **BREAKING** Unwraps and assert guards now panic with an issue as the cause. assertIsolated, assertAnyIsolated, assertEliminated and assertAllEliminated, and through them every unwrap and expect… of Option, Result, Either, FailureMode, Latch and Poll, throw a Panic (from @sekhmet/primordials/panic, re-exported by @sekhmet/panic) instead of a plain Error. The message is unchanged: the one you gave expect, or the default. The cause is no longer the enum but an @sekhmet/issue Issue, which also names the panic: enum/UnexpectedVariant (from the isolating guards and every unwrap; its value is { expected, actual, cause }: the kinds required, the enum, and the payload of the variant found, such as an Err's error, with no cause key for a variant like None that holds none) or enum/ForbiddenVariant (from the eliminating guards; its value is { forbidden, actual, cause }), so the panic reads Panic (enum/UnexpectedVariant). Since the payload is the issue's cause, rendering the issue follows it, so unwrapping an Err whose error is an issue reports that issue too. Code that read the enum from error.cause reads value(cause).actual instead; instanceof Error still holds. @sekhmet/enum now depends on @sekhmet/issue (#164)

## [0.14.0] - 2026-12-04

### Changed

- **BREAKING** Main's Option.or and orElse, and Result's and, andThen, or and orElse, infer what their mini functions do (#237): each is mini's signature with self as a typed this, so the receiver and the argument join as in mini (two string-literal errors make a union, a null fallback widens a value, the wider of two classes wins). Decided and @sekhmet/enum/decided are removed: drop imports of it, and annotations that spelled it. A union of Results whose callback would be handed different types, such as (Result<string, E> | Result<number, E>).andThen(...), no longer compiles, as in mini: annotate it with one type (Result<string | number, E>). Calls that were rejected for widening (a null, a second literal, any, an empty Map) now compile and widen: annotate the result where the narrower type matters. Mini's and and or on Result, and and on Option, accept a union of receivers that disagrees on a type they don't use; new export: Erased from @sekhmet/enum/core. A main Result narrowed by isOk, isErr, isOkAnd or isErrAnd is now read from its variant, as mini's functions already read one (mini is unchanged here). After isOk, the value's type is taken for the error too: found.and(Err(e)) and found.andThen(() => Err(e)) no longer compile for any error, even the receiver's own, and found.andThen((n) => Ok(String(n))) is a Result<string, number>, not a Result<string, never>. After isErr, the error's type is taken for the value: missed.or(Ok(0)), missed.orElse(() => Ok(0)) and missed.orElse((e) => Ok(e.id)) no longer compile. In generic code, first.isOk() ? first.and(next) : undefined no longer compiles, even when next shares first's error. Name the types to get past it (found.and<never, NotFound>(Err(e)), missed.or<never, number>(Ok(0)), first.and<U, E>(next); in mini, and<number, NotFound, never>(found, Err(e)), or<number, NotFound, never>(missed, Ok(0)), and<T, E, U>(first, next)), or annotate the receiver back to the whole Result (const whole: Result<number, NotFound> = found). In generic code, a wrong fallback on a nullable receiver (Result<T | null, E>) after a right one, in one chain or two calls, compiles in main and mini alike, annotated or not, a TypeScript bug (microsoft/TypeScript#65752).

## [0.13.2] - 2026-12-01

### Fixed

- Decided<Self, Arg> accepts a generic Self whatever Arg is, so in code generic over a main Option, Result or Effect a chain type-checks after a step declared to have no error or no value (result.andThen(keep).andThen(next), where keep returns a Result<T, never>), and a Result<T, E | NotFound> still takes an Err(new NotFound()) after a step that fails with E. Every concrete type is unchanged

## [0.13.1] - 2026-12-01

### Fixed

- Ask for @sekhmet/primordials ^0.1.1, so that @sekhmet/panic 0.6.0 and what it depends on share one copy of it even under a lockfile that holds 0.1.0. Update your @sekhmet packages together: primordials 0.1.0 and a newer copy can't read each other's structs, so a read across them fails with "Cannot read properties of undefined (reading 'variant')" (#164)

## [0.13.0] - 2026-12-01

### Changed

- **BREAKING** Main Option's or and orElse, and Result's and, andThen, or and orElse, keep the receiver's type, and take the argument's only where the receiver's is never: counts.or(Some(new Map())) keeps its Map<string, number>, and a call never makes a union. Two literals of one primitive, null on a value type, a misspelled literal, an unknown, and a class the receiver's structurally fits no longer type-check as an argument; or<number | null>(…) widens. @sekhmet/enum/decided exports Decided, the type that main's signatures name

## [0.12.0] - 2026-11-30

### Changed

- **BREAKING** Option is immutable: insert, getOrInsert, getOrInsertWith, replace, take and takeIf move to OptionSlot, a new invariant type that holds an Option (@sekhmet/enum/option-slot); build one with optionSlot(initial) and read it with state(). A snapshot state() hands out never changes, and @sekhmet/enum/option/mini/mutation is gone
- **BREAKING** Latch is immutable: the activate and deactivate functions move to LatchSlot, a new invariant type that holds a Latch (@sekhmet/enum/latch-slot); build one with latchSlot(initial) and read it with state(). What returned the latch it switched now returns the slot, the Replace forms return the Latch the slot held, and @sekhmet/enum/latch/mini/mutation is gone

## [0.11.0] - 2026-11-30

### Changed

- **BREAKING** Main Option's or and orElse, and Result's and, andThen, or and orElse, infer from the receiver and the argument together, as mini's do, so None().or(Some(1)) type-checks; types TypeScript can join (two literals of one primitive, null, a class the other structurally fits) now join; a subclass overriding one repeats its signature

## [0.10.0] - 2026-11-30

### Changed

- **BREAKING** Name FailureMode's unwraps and transforms after their variants (expectOpen, unwrapOpen, openOr, openOrElse, mapOpen and inspectOpen become expectFailedOpen, unwrapFailedOpen, failedOpenOr, failedOpenOrElse, mapFailedOpen and inspectFailedOpen, and the same for Closed), and add Poll's ready accessor

## [0.9.0] - 2026-11-30

### Changed

- **BREAKING** Name FailureMode's accessors after their variants: open and closed become failedOpen and failedClosed

## [0.8.0] - 2026-11-29

### Added

- Add FailureMode (FailedOpen/FailedClosed), the decision a failing guard makes (#101), at @sekhmet/enum/failure-mode: predicates with their …And forms, open and closed accessors returning an Option, unwraps, map (both sides of a FailureMode<T, T>), mapOpen and mapClosed, and toEither/fromEither. Its two variants are symmetric, so its names follow Either: the fallbacks are openOr and closedOr, not unwrapOpenOr, and it has no or/orElse (owner, 2026-11-29)

## [0.7.0] - 2026-11-29

### Added

- Add Option unwrapOrElse, which computes the fallback for None lazily

## [0.6.0] - 2026-11-28

### Added

- Poll's expectReady(poll, message) unwraps a Ready and throws the message on Pending, like Option's expect (#114)

## [0.5.0] - 2026-11-20

### Added

- Add Either<L, R> (Left/Right) at @sekhmet/enum/either, ported from Rust's either crate (#85)

## [0.4.0] - 2026-11-20

### Added

- ControlFlow: Rust's std::ops::ControlFlow at @sekhmet/enum/control-flow (main) and @sekhmet/enum/control-flow/mini. Continue(value) and Break(value) constructors, with ControlFlow<B, C = undefined>; isBreak and isContinue type guards; breakValue and continueValue to an Option; breakOk and continueOk to a Result; mapBreak and mapContinue; and intoValue for a ControlFlow<T, T> alone (in main, a method whose this parameter is that shape) (#79)

## [0.3.0] - 2026-11-20

### Changed

- **BREAKING** Receiver-constrained methods, as in Rust: main Option's flatten, transpose and unzip are methods whose this parameter is the receiver shape they need (Option<Option<T>>, Option<Result<T, E>>, Option<[T, U]>), replacing main's standalone flatten, transpose and unzip with no aliases (mini keeps its functions). New: Result.transpose for Result<Option<T>, E>, Result.flatten for Result<Result<T, E>, E>, and Poll.mapOk/mapErr for Poll<Result<T, E>>, each in mini and main; main Poll converts a returned Result to a main Result (#72)

## [0.2.0] - 2026-11-17

### Added

- Add maybe to build an Option from a nullable value, fallible and fallibleAsync to capture a function's throws as a Result, and promiseResult to build a promised Result from a Promise-style executor
