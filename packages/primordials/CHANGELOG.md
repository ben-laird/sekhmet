# Changelog

All notable changes to this Package are documented in this file. The
format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this Package adheres to [Semantic Versioning](https://semver.org/).

## [0.1.2] - 2026-12-01

### Fixed

- Two copies of this package recognize each other's panics: every panic carries a registered mark, Symbol.for("@sekhmet/panic@1"), and Panic's own instanceof reads it, so a directly installed copy (npm and Bun) and the one other packages use count as one. A subclass keeps the ordinary check. instanceof Panic now also refuses a Proxy of a panic and an object that only has its prototype, as boundaries already did. 0.1.1 and earlier have no mark, so update your @sekhmet packages together (#270)

## [0.1.1] - 2026-12-01

### Fixed

- The Panic class, panic and panicWithoutCause live in @sekhmet/primordials/panic, and @sekhmet/panic re-exports them, so no import changes: code below @sekhmet/panic can panic with the class its boundaries recognize, and two copies of @sekhmet/panic on one primordials share their panics instead of wrapping each other's. A Panic from a panic package before 0.6.0 is still wrapped (#164)
- Copies of this package share Struct's key, Symbol.for("@sekhmet/struct@1"), so two copies loaded together read each other's structs (enums, vows, effects) instead of crashing with "Cannot read properties of undefined". The number is the layout's version. 0.1.0 has a key of its own, so it still can't read a newer copy's structs; instanceof and types stay each copy's own. Update your @sekhmet packages together, so that no lockfile keeps 0.1.0 beside this version: a read across the two fails with "Cannot read properties of undefined" (#164)
