# Changelog

All notable changes to this Package are documented in this file. The
format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this Package adheres to [Semantic Versioning](https://semver.org/).

## [0.9.0] - 2026-12-14

### Changed

- **BREAKING** isPanicHookFailure is replaced by hookFailureInfo(thrown: unknown), which hands out the HookFailureInfo of a Panic (panic/HookFailure) as an Option: Some of the issue's value when thrown is that panic (recognized as before, by its cause issue's code and a value holding payload and thrown, across copies), and None for anything else, never throwing. The root's hookFailureInfo returns the main Option from @sekhmet/enum/option, and @sekhmet/panic/mini's the mini one. isPanicHookFailure is removed outright, with no alias: replace if (isPanicHookFailure(p)) { Issue.fromMini(p.cause).value().payload } with hookFailureInfo(p).map((info) => info.payload) (#346)

## [0.8.0] - 2026-12-08

### Changed

- **BREAKING** Outcome has two variants: Outcome<T, P = unknown> = Ok(T) | Panicked(P), Rust's thread::Result. Ok means the work returned without panicking; fallible work under a boundary is Outcome<Result<T, E>, P>, an expected failure being Ok(Err(error)). catchUnwind returns Vow<Outcome<T>> (was Vow<Outcome<T, never, unknown>>), and the boundary's Outcome<Result<T, E>> needs no conversion. New: andThenOk on an Outcome<Result<T, E>, P> runs a fallible step on the inner Ok value and passes an Err or a Panicked through; intoInner(this: Outcome<T, never>): T replaces intoResult. Changed: recover(handler: (payload: P) => T) returns T; panicResult takes any Outcome<T, P> and returns Result<T, P> (intoNested merged into it); flattenEither turns an Outcome<Outcome<T, P>, Q> into an Outcome<T, Either<P, Q>>. Removed outright: Err, isErr, isErrAnd, err, ok, mapErr, inspectErr, mapOr, mapOrElse, expect, expectErr, unwrapErr, unwrapOr, unwrapOrElse, or, orElse, fromResult (Ok(result) is the conversion), fromCaught (the identity now), intoNested, intoResult, flattenResult, and the panic/RuledOutErr issue. Reach the Result through map or unwrap: o.map((r) => r.mapErr(f)), o.unwrap().unwrapErr(), o.unwrap().unwrapOr(fallback). (#311)

## [0.7.0] - 2026-12-04

### Added

- Add `describeThrown(thrown)`, exported from `@sekhmet/panic`, `@sekhmet/panic/mini` and `@sekhmet/panic/mini/describe`: it describes any value as text for a panic's message, and never throws. An error-like object reads as `name: message`, any other object as its tag (`[object Object]`) without calling its `toString`, and a primitive as its string (a Symbol as `Symbol(description)`, the empty string as `an empty string`). A Proxy whose traps throw, a revoked Proxy, a throwing getter, `toString` or `Symbol.toStringTag`, and a null-prototype object all still give text (`an unreadable object` when nothing can be read). It is what the panic package already used to build its foreign wrapper's, hook failure's and `panic/RuledOutErr`'s messages, now public so every package builds messages from runtime values the same way. (#164)

### Changed

- **BREAKING** Panic's own panics carry an issue (`@sekhmet/issue`, now a dependency) as their cause, and the default hook renders one. defaultPanicHook prints a panic whose cause is an issue (from any copy of @sekhmet/issue) as its header, then render's text (code: message, hint, docs and the caused-by chain, less the code: message line when the panic's message already starts with the issue's), then its stack frames, instead of handing the issue's struct to the console. Breaking: the panic a boundary throws when its hook throws is now named `Panic (panic/HookFailure)` (it was `Panic (PanicHook)`), and its cause is an issue coded `panic/HookFailure` whose value is the HookFailureInfo `{ payload, thrown }`, not that object itself. The panic's message names both, as `The panic hook threw <thrown> while reporting <payload>.` (it was `the panic hook threw while reporting a panic`), so the report still shows them; the issue's message is the stable `The panic hook threw while reporting a panic.` isPanicHookFailure narrows to `Panic<Issue<HookFailureInfo>>`, so read `value(payload.cause).payload` (or `Issue.fromMini(payload.cause).value()` in main) where you read `payload.cause.payload`. It recognizes a hook failure by its cause issue's code, so it accepts one thrown by another copy of the package, and a Panic built by hand with that cause too. panicResult and fromCaught, handed the Err their type rules out, panic as `Panic (panic/RuledOutErr)` with an issue holding `{ conversion, error }` (they panicked as `Panic (Outcome)` with no cause). `PanicHookFailure` is renamed `HookFailureInfo`, no alias. (#164, #276)

## [0.6.1] - 2026-12-01

### Fixed

- A boundary, asPanic and the default hook recognize a Panic from another copy of @sekhmet/primordials (0.1.2 or later), as instanceof Panic does: it is kept as is and reported once, where it was wrapped as Panic (Foreign). Update your @sekhmet packages together (#270)

## [0.6.0] - 2026-12-01

### Changed

- **BREAKING** catchUnwind wraps a foreign throw (a throw or rejection of anything but a Panic) in a Panic (Foreign) whose cause is the thrown value: the hook reports the wrapper, Panicked holds it, and unwrap and resumeUnwind throw it, so a thrown primitive is reported once however many boundaries it crosses. Read the original from .cause (payload instanceof Panic && payload.cause instanceof SyntaxError). A runtime reuses a thrown object's wrapper wherever it catches that object raw, so it is still reported once (a primitive thrown again is a new panic); resumeUnwind of a raw value throws its wrapper; PanicHookFailure.payload is the wrapper; and a hook's stack is always set, the thrown error's own frames where it has any. asPanic({ thrown, name }) wraps a value by hand under a name of your own. The default hook hands any Panic's object cause that has no stack to the console, typed causes included, and no longer throws on an object the console cannot print. Update your @sekhmet packages together: under a lockfile that holds @sekhmet/primordials 0.1.0, updating only some loads a second copy of it, and 0.1.0 and a newer copy can't read each other's structs, so the main catchUnwind fails with "Cannot read properties of undefined (reading 'variant')" (#164)

### Fixed

- The Panic class, panic and panicWithoutCause live in @sekhmet/primordials/panic, and @sekhmet/panic re-exports them, so no import changes: code below @sekhmet/panic can panic with the class its boundaries recognize, and two copies of @sekhmet/panic on one primordials share their panics instead of wrapping each other's. A Panic from a panic package before 0.6.0 is still wrapped (#164)

## [0.5.0] - 2026-11-30

### Changed

- **BREAKING** Name Outcome's panic-channel functions after the Panicked variant: isPanicAnd, mapPanic and inspectPanic become isPanickedAnd, mapPanicked and inspectPanicked

## [0.4.0] - 2026-11-29

### Changed

- **BREAKING** This reverses 0.3.0's promise that a throwing dependent of an async catchUnwind vow is "reported throw by throw, not as the vow's AggregateError". The runtime no longer unpacks any AggregateError: reporting is once per boundary by identity, and no error class is treated specially. With @sekhmet/vow rethrowing a single dependent's throw unchanged, one throwing dependent is still reported as itself, so one that unwraps an already-reported Panicked is not reported again, and panics.catchUnwind(() => resolve(x)) now reports a single throwing waiter once. Two or more throws in one resolve now reach the hook as one AggregateError, and a panic inside it may be reported again. Also fixed: in an async double fault (the hook throws for a rejection, then for a dependent), the first Panic (PanicHook) is the one that escapes; later hook failures are dropped, though their payloads were still passed to the hook (#125)
- **BREAKING** The root is now panic's main: definePanicRuntime returns a runtime whose catchUnwind settles a main Vow (from @sekhmet/vow) of a main Outcome (from @sekhmet/panic/outcome), so its result chains (runtime.catchUnwind(fn).poll().expectReady("sync")). PanicRuntime and PanicBoundary at the root are the main types; a main runtime still passes wherever @sekhmet/panic/mini's PanicRuntime or PanicBoundary is expected, since main values subclass mini ones. Code that compares the root runtime's outcomes with mini Ok or Panicked values (assertEquals checks the class) must use @sekhmet/panic/outcome's, or take the runtime from @sekhmet/panic/mini, which is unchanged (#125, #109)

## [0.3.0] - 2026-11-28

### Added

- Add PanicBoundary, the runtime narrowed to catchUnwind and resumeUnwind, and Outcome's fromCaught, which flattens a caught Result (#114)

### Changed

- **BREAKING** One catchUnwind(fn) for sync and async work, returning a Vow<Outcome<T, never, unknown>>: sync work settles it before the call returns, a returned thenable is adopted (its rejection is Panicked), and dependents of an async vow run inside the boundary. catchUnwindAsync is removed. A hook that throws on async work no longer rejects a promise: the vow settles as Panicked and the Panic (PanicHook) escapes as an unhandled rejection. Panic now depends on @sekhmet/vow (#114)

### Fixed

- A thenable that rejects synchronously inside its then call, under a hook that throws, no longer loses the Panic (PanicHook): it escapes catchUnwind, as when then itself throws (#114)
- A throwing dependent of an async catchUnwind vow is reported throw by throw, not as the vow's AggregateError, so a dependent that unwraps a Panicked no longer reports its payload twice (#114, #105)
- catchUnwind reads a returned thenable's then once and calls it with Reflect.apply, as await does, instead of reading it again to adopt it (#114)

## [0.2.0] - 2026-11-20

### Added

- Add Outcome<T, E, P> (Ok/Err/Panicked) at @sekhmet/panic/outcome, keeping a thrown bug apart from an expected error: the ordinary combinators pass a panic through untouched, and the panic channel has isPanicAnd, mapPanic, recover and resume (#86)

### Changed

- **BREAKING** catchUnwind and catchUnwindAsync return Outcome<T, never, unknown> (Ok or Panicked) instead of Result<T, unknown>; recover turns a caught panic into an app error, and panicResult gives the old Result (#86)

## [0.1.2] - 2026-11-18

### Fixed

- Restructure the docs along Diátaxis (tutorial, how-to guides, concepts) and move the Rust std::panic mapping into the module docs

## [0.1.1] - 2026-11-16

### Fixed

- defaultPanicHook prints the same 'panicked: Name: message' header on every engine (V8, Bun, Firefox, WebKit), followed by the stack frames
- Generate IDs with crypto.getRandomValues instead of crypto.randomUUID, so fork() and panics work on plain-HTTP browser pages
