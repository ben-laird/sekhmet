# Changelog

All notable changes to this Package are documented in this file. The
format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this Package adheres to [Semantic Versioning](https://semver.org/).

## [0.5.0] - 2026-12-14

### Changed

- **BREAKING** The panic guards are replaced by info accessors that hand out a main Option of the info: isTodoPanic, isUnimplementedPanic, isUnreachablePanic and isInvariantPanic are removed outright, with no aliases, for todoInfo, unimplementedInfo, unreachableInfo and invariantInfo, each (thrown: unknown) => Option<…Info> with the main Option from @sekhmet/enum/option. Each recognizes the panic exactly as its guard did (instanceof Panic, then the cause issue's code and the info's fields and types, across copies) and returns Some of the issue's value, or None for anything else, never throwing. Replace if (isTodoPanic(p)) { Issue.fromMini(p.cause).value().description } with todoInfo(p).inspect(({ description }) => …), or todoInfo(p).expect(…). The package now depends on @sekhmet/enum (#346)

## [0.4.0] - 2026-12-04

### Changed

- **BREAKING** Every helper's panic now carries an @sekhmet/issue issue as its cause, thrown with raiseToPanic: the issue's code is workflow/Todo, workflow/Unimplemented, workflow/Unreachable or workflow/Invariant (for invariant, invariantEqual, defined and satisfies), its message is the panic message's header line, and its value is the record that used to be the panic's cause, renamed for what it now is, the issue's info: TodoCause is TodoInfo, UnimplementedCause is UnimplementedInfo, UnreachableCause is UnreachableInfo and InvariantCause is InvariantInfo, with the same shapes and no aliases. The panic is named after the code, so Panic (Todo) is now Panic (workflow/Todo), and so on; the messages are unchanged. isTodoPanic, isUnimplementedPanic, isUnreachablePanic and isInvariantPanic now recognize a panic by its cause issue's code: they check instanceof Panic, then read the cause once as an issue, so they accept a panic and an issue from another copy of the packages, and never throw. They also check that the issue's value has every field of the info record, each of the type the record declares (a subtask list of subtasks, a URL or undefined, an invariant check of a known kind with its fields), so they never narrow to a record the value isn't. Any Panic whose cause is such an issue passes, even one built by hand. They narrow to Panic<Issue<TodoInfo>> and so on, with the mini Issue: replace payload.cause.description with Issue.fromMini(payload.cause).value().description (Issue from @sekhmet/issue/issue), or value(payload.cause).description with the mini value. The package now depends on @sekhmet/issue (#164, #276)

## [0.3.0] - 2026-12-01

### Changed

- **BREAKING** Ask for @sekhmet/panic ^0.6.0, which is incompatible with the panic asked for before, and panic with its Panic, so a boundary of that release hands on what this package throws instead of wrapping it as a foreign throw. An older panic's instanceof Panic does not match it. Update your @sekhmet packages together: under a lockfile that holds @sekhmet/primordials 0.1.0, updating only some loads a second copy of it, and 0.1.0 and a newer copy can't read each other's structs, so a read across them fails with "Cannot read properties of undefined (reading 'variant')" (#164)

## [0.2.1] - 2026-11-18

### Fixed

- Document each helper's message format, rendering and option fallbacks in the API docs, and restructure the guides along Diátaxis

## [0.2.0] - 2026-11-17

### Added

- Add invariantEqual, Rust's assert_eq!: panics as Panic (Invariant) showing both values when actual and expected differ by Object.is or a custom equals
- Add defined and satisfies: invariant checks that return the value narrowed (defined removes null, undefined or both, never testing truthiness; satisfies narrows by a type guard) and panic as Panic (Invariant)

### Changed

- **BREAKING** InvariantCause records which check failed as a check field discriminated by kind; invariant's falsy condition moves to cause.check.condition
