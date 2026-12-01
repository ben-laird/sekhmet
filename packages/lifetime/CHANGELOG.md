# Changelog

All notable changes to this Package are documented in this file. The
format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this Package adheres to [Semantic Versioning](https://semver.org/).

## [0.7.0] - 2026-12-01

### Changed

- **BREAKING** A cleanup or cause mapping that throws anything but a Panic is reported to the hook as the Panic (CleanupFailed) or Panic (CauseMappingFailed) the end report holds, not as the raw value: it is one panic, so rethrowing it under the same runtime does not report it twice. One raw object thrown by two cleanups is two panics, each reported, where it was reported once. Its message (and Panic (InitFailed)'s and Panic (ListenerFailed)'s) is now the thrown error's name and message (TypeError: closed, where it was closed), its stack keeps the thrown error's frames under its own header, and a value that cannot be read no longer escapes as a double fault. Update your @sekhmet packages together: under a lockfile that holds @sekhmet/primordials 0.1.0, updating only some loads a second copy of it, and 0.1.0 and a newer copy can't read each other's structs, so a read across them fails with "Cannot read properties of undefined (reading 'variant')" (#164)

## [0.6.0] - 2026-11-30

### Changed

- **BREAKING** Structure Phase, Registration, Adoption and SetupEnd like Option: a constructor per variant, predicates, accessors and unwraps, each enum on its own export path (adoption and setup-end are new; phase/mini/phase and registration/mini/registration become …/mini/core); adopt returns a main Adoption and setup ends with a main SetupEnd

## [0.5.0] - 2026-11-29

### Changed

- **BREAKING** Every end report is now a main Result (from @sekhmet/enum/result), so it chains: the one ended dispatches and end returns, Ended's in phase(), and the one AfterEnd's vow settles in a Registration, as in (await lifetime.end("done").wait()).isOk(). EndReport is now an alias over the main Result, exported from @sekhmet/lifetime/phase (and its mini) as well as the root, since it names the payload Ended holds. Phase and Registration are main enums generated from mini ones, with new export paths: @sekhmet/lifetime/phase and @sekhmet/lifetime/registration (the main enums, also at the root), and @sekhmet/lifetime/phase/mini and @sekhmet/lifetime/registration/mini (the tree-shakable mini enums, with ./phase/mini/phase and ./registration/mini/registration). A main value subclasses the mini one, so it still passes wherever a mini Result, Vow, Phase or Registration is expected. Code that compares a report with a mini Ok or Err (assertEquals checks the class) must use the main constructors instead (#109)

## [0.4.0] - 2026-11-29

### Changed

- **BREAKING** Lifetime now hands out main values, so they chain: Lifetime's value and with return a main Option (from @sekhmet/enum/option), Resource's start returns a main Vow (from @sekhmet/vow) of a main Outcome (from @sekhmet/panic/outcome), as in resource.start({ input, panics }).poll().expectReady("sync").unwrap(), and the ending and ended signals poll main Polls through @sekhmet/dispatch. A main value subclasses the mini one, so it still passes wherever a mini Option, Vow or Outcome is expected. Code that compares these values with mini Some, None, Ok, Panicked or Ready (assertEquals checks the class) must use the main constructors instead (#109)

## [0.3.0] - 2026-11-28

### Changed

- **BREAKING** Remove LifetimePanics: Lifetime and Resource.start take @sekhmet/panic's PanicBoundary. On an async double fault a cleanup or init now fails with its own panic, and the Panic (PanicHook) escapes as an unhandled rejection, instead of becoming the failure (#114)
- **BREAKING** Resource.start settles a Vow<Outcome<Lifetime<T, C>, never, unknown>>: Ok(lifetime), or Panicked(payload) when init panicked, in place of Result<Lifetime<T, C>, Panic<unknown>>. Read it with @sekhmet/panic/outcome's isPanicked, unwrapPanicked and unwrap, which throws the payload again (#114)

### Fixed

- The panic hook now reports init's Panic (InitFailed) wrapper, with the original payload as its cause, instead of the raw payload; the SetupTeardownFailed carrier is recorded as reported without reaching the hook. Unwrapping start's Panicked into an outer boundary of the same runtime no longer reports it again (#114)

## [0.2.0] - 2026-11-20

### Changed

- **BREAKING** LifetimePanics takes @sekhmet/panic's new catchUnwind and catchUnwindAsync, which return an Outcome instead of a Result (#86)
