# Changelog

All notable changes to this Package are documented in this file. The
format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this Package adheres to [Semantic Versioning](https://semver.org/).

## [0.5.1] - 2026-12-04

### Fixed

- Building a DispatchSignal outside the package, which the types already refuse, throws a Panic (IllegalConstructor) with the same message, where it was a TypeError; new DispatchSignal() with no argument panics the same way. Code that checks instanceof TypeError for it checks instanceof Panic instead (#164)

## [0.5.0] - 2026-12-01

### Changed

- **BREAKING** A throw of anything but a Panic in user code run under panics reaches the hook, and a Panicked, as a Panic (Foreign) whose cause is the thrown value: a listener's (dispatch), a parser's, mapping's or rejection's (schema, also what toStandard's validate throws), and a dependent's of a recovery (issue). A foreign throw unwrapped out of one boundary inside a fromPromise repair now settles Panicked, not Err. Update your @sekhmet packages together: under a lockfile that holds @sekhmet/primordials 0.1.0, updating only some loads a second copy of it, and 0.1.0 and a newer copy can't read each other's structs, so a read across them fails with "Cannot read properties of undefined (reading 'variant')" (#164)

## [0.4.0] - 2026-11-29

### Changed

- **BREAKING** Dispatch now hands out main values, so they chain: DispatchController's dispatch returns a main Option (from @sekhmet/enum/option), every DispatchSignal's poll returns a main Poll (from @sekhmet/enum/poll), and toVow returns a main Vow (from @sekhmet/vow), as in controller.dispatch(value).isNone() or signal.poll().expectReady("dispatched"). A main value subclasses the mini one, so it still passes wherever a mini Option, Poll or Vow is expected. Code that compares these values with mini Some, None, Ready or Pending (assertEquals checks the class) must use the main constructors instead (#109)

## [0.3.0] - 2026-11-28

### Changed

- **BREAKING** Remove CatchUnwind: new DispatchController({ panics }), DispatchSignal.dispatched({ value, panics }) and DispatchSignal.fromAbortSignal({ signal, panics }) take @sekhmet/panic's PanicBoundary, the runtime itself, instead of runtime.catchUnwind (#114)
- **BREAKING** DispatchSignal.dispatched({ value }) takes no panic runtime: its listeners run at once inside the whenDispatched call that adds them, so a listener that throws now propagates to that caller instead of being caught and reported (#114)

## [0.2.0] - 2026-11-20

### Changed

- **BREAKING** CatchUnwind, the boundary a DispatchController runs its listeners in, is @sekhmet/panic's new catchUnwind, which returns an Outcome instead of a Result (#86)
