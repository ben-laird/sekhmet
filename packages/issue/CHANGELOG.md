# Changelog

All notable changes to this Package are documented in this file. The
format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this Package adheres to [Semantic Versioning](https://semver.org/).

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
