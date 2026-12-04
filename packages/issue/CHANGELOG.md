# Changelog

All notable changes to this Package are documented in this file. The
format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this Package adheres to [Semantic Versioning](https://semver.org/).

## [0.7.0] - 2026-12-04

### Added

- Add `toPanic(issue, { message? })` (mini, from `@sekhmet/issue/issue/mini` and `@sekhmet/issue/issue/mini/raise`) and `issue.toPanic({ message? })` (main): the `Panic` that `raiseToPanic` throws, returned instead of thrown, for a panic that is handed on (rejected, settled as a payload, or collected). It is named after the issue's code, worded with the caller's message or the issue's, and caused by the issue, from one read of each, and never throws; `raiseToPanic` now throws what it returns. (#164)
- isIssue(value) says whether a value is an issue, recognized by its shape rather than instanceof, so an issue built by another copy of the package counts too: a struct under primordials' shared struct key whose params hold a string code and message, a value, and a hint and docs that are strings when present (the layout of issue 0.6.0 and later; older issues are not recognized). An enum's, vow's or effect's struct is not one, and a value whose reads throw (a hostile Proxy) is not one either; it never throws. It is exported from @sekhmet/issue/issue/mini, its new path @sekhmet/issue/issue/mini/predicates, and @sekhmet/issue/issue, where it narrows to the mini Issue. readIssue(value) reads a value once as an issue and returns a snapshot, a new Issue of this copy holding what each field held at that read (sharing the value), or undefined; it never throws, so a value behind getters or a Proxy cannot change its answer afterwards. It is exported from the same barrels and its new path @sekhmet/issue/issue/mini/read; main's returns a main Issue. render now reads the issue and each cause once and follows a cause with that shape, so a cause from another copy renders too, and prints each issue of a cycle once, even rendering a readIssue snapshot. It never throws and always ends: an issue it cannot read renders as <an issue that couldn't be read>, a cause whose reads throw ends the chain, and after 100 causes it prints a … line and stops (#164)
- raiseToPanic(issue, { message? }) makes an issue a panic: it throws a Panic whose name is the issue's code (it reads Panic (<code>), or just Panic for an empty code), whose message is the issue's unless options.message gives one, and whose cause is the issue itself. It reads the issue once and always throws a Panic: an issue it cannot read gives an unnamed Panic, with the caller's message or one saying so, caused by the value, and a caller's message it cannot read counts as absent. It is exported from @sekhmet/issue/issue/mini and its new path @sekhmet/issue/issue/mini/raise, with its RaiseToPanicOptions type, and is the method issue.raiseToPanic({ message? }) on main Issue (#164)

## [0.6.0] - 2026-12-04

### Changed

- **BREAKING** An Issue is now a plain, immutable description with no state: Issue<T> takes one type parameter (the residue R is gone) and is covariant in T. issue({ value, code, message, hint?, docs? }) builds one, and code, message, hint, docs, wrap and render are what is left, with one new reader: value() returns the issue's T directly (0.5.0 read it through unhandled(), as an Option). wrap's value is Wrapped<T>, and render follows causes with no "(handled)" mark. Removed outright, with no replacement in this package: the @sekhmet/issue/state feature (IssueState and its Unhandled and Handled), the @sekhmet/issue/attempt feature (Attempt, AlreadyHandled, Handled, Failed, Panicked and their functions), and the issue functions that read or switched the state: state, unhandled, handled, isUnhandled(And), isHandled(And), attempt, handle, recoverWith (and RecoverWithOptions), toResult, inspectUnhandled, inspectHandled, expectHandled, unwrapHandled, handledOr(Else), expectUnhandled, unwrapUnhandled and unhandledOr(Else), with the paths @sekhmet/issue/issue/mini/handling, …/predicates and …/unwrap. Recovery and its combinators leave the package too: @sekhmet/issue/recovery and its mini paths are gone. There is no published Recovery until @sekhmet/effect's Effect covers it (#249); it lives on, unchanged, only in the unpublished @sekhmet/breaker. If you use @sekhmet/issue/recovery, stay on @sekhmet/issue 0.5.0, or replace a recovery with a plain function of the issue's value, running async work under your panic runtime's catchUnwind for an Outcome. Keep the result where you kept the residue, and drop the second type argument from Issue and issue (#164)

## [0.5.0] - 2026-12-01

### Changed

- **BREAKING** A throw of anything but a Panic in user code run under panics reaches the hook, and a Panicked, as a Panic (Foreign) whose cause is the thrown value: a listener's (dispatch), a parser's, mapping's or rejection's (schema, also what toStandard's validate throws), and a dependent's of a recovery (issue). A foreign throw unwrapped out of one boundary inside a fromPromise repair now settles Panicked, not Err. Update your @sekhmet packages together: under a lockfile that holds @sekhmet/primordials 0.1.0, updating only some loads a second copy of it, and 0.1.0 and a newer copy can't read each other's structs, so a read across them fails with "Cannot read properties of undefined (reading 'variant')" (#164)

## [0.4.0] - 2026-11-30

### Changed

- **BREAKING** Name Issue's readers and unwraps after IssueState's variants, so the two read the same (value and residue become unhandled and handled; expectResidue, unwrapResidue, residueOr and residueOrElse become expectHandled, unwrapHandled, handledOr and handledOrElse; expectValue, unwrapValue, valueOr and valueOrElse become expectUnhandled, unwrapUnhandled, unhandledOr and unhandledOrElse; inspectResidue and inspect become inspectHandled and inspectUnhandled)

## [0.3.0] - 2026-11-30

### Changed

- **BREAKING** Name IssueState's unwraps and Attempt's transforms after their variants (expectResidue, unwrapResidue, residueOr and residueOrElse become expectHandled, unwrapHandled, handledOr and handledOrElse; expectValue, unwrapValue, valueOr and valueOrElse become expectUnhandled, unwrapUnhandled, unhandledOr and unhandledOrElse; Attempt's mapErr and inspectErr become mapFailed and inspectFailed), and add Attempt's alreadyHandled and handled accessors

## [0.2.0] - 2026-11-30

### Changed

- **BREAKING** Name IssueState's and Attempt's accessors after their variants: IssueState's value and residue become unhandled and handled, and Attempt's error becomes failed
