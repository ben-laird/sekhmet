# Changelog

All notable changes to this Package are documented in this file. The
format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this Package adheres to [Semantic Versioning](https://semver.org/).

## [0.10.0] - 2026-12-04

### Changed

- **BREAKING** When two or more dependents throw in one resolve, it now throws a Panic (from @sekhmet/primordials/panic, re-exported by @sekhmet/panic) named Panic (vow/DependentsThrew), not a plain AggregateError. Its cause is an @sekhmet/issue issue with the code vow/DependentsThrew, the message "Several dependents threw while a vow resolved." and the value DependentsThrewInfo ({ thrown }, a new exported type): every throw, unchanged, in the order the dependents ran; the panic's message counts them ("2 dependents threw while a vow resolved."). Read readIssue(error.cause)?.value().thrown (from @sekhmet/issue/issue) where you read error.errors. A single throw is still rethrown unchanged, and derived vows still nest one level's throws inside the next level's panic. A panic boundary now reports that panic as itself instead of wrapping an AggregateError as Panic (Foreign); report-once still never looks inside it. The package now depends on @sekhmet/issue (#164)

## [0.9.0] - 2026-12-01

### Changed

- **BREAKING** Ask for @sekhmet/enum ^0.13.1, which is incompatible with the ^0.12.0 asked for before, and for @sekhmet/primordials ^0.1.1, so that @sekhmet/panic 0.6.0 and what it depends on share one copy of it even under a lockfile that holds 0.1.0. Update your @sekhmet packages together: primordials 0.1.0 and a newer copy can't read each other's structs, so a read across them fails with "Cannot read properties of undefined (reading 'variant')" (#164)

## [0.8.0] - 2026-11-30

### Changed

- **BREAKING** isPending returns a plain boolean, in mini and main: it narrowed to the Pending variant, which went stale when the vow resolved, so a match with only a Pending arm type-checked and threw. Give the match a Resolved arm, or match poll(vow), an immutable Poll; isResolved and isResolvedAnd still narrow

## [0.7.0] - 2026-11-29

### Changed

- **BREAKING** When exactly one dependent throws, resolve now rethrows that value unchanged instead of wrapping it in a one-element AggregateError, so its identity survives and a panic boundary recognizes a payload it already reported. A caller that caught resolve's AggregateError for a single throw now gets the throw itself. Two or more throws are still one plain AggregateError of them. Derived vows (map, andThen, zip, zipWith, all) follow the same rule at each level, so a single throw anywhere in a chain surfaces unchanged at the top (#125)

## [0.6.0] - 2026-11-29

### Added

- isResolvedAnd(vow, predicate) tests a resolved vow's value, narrowing the vow to Vow<U> for a type guard, like Option's isSomeAnd (#111)

### Changed

- **BREAKING** @sekhmet/vow is now the main, method-chaining Vow: a class extending the mini Vow with every operation as a method (map, andThen, zip, zipWith, wait, value, poll, isResolved, isResolvedAnd, isPending) and Vow.fromMini. resolved, vowWithResolver, all and new Vow return main vows, and value and poll return enum's main Option and Poll. The root no longer exports the free functions that became methods: call the method (vow.map(f)), or import the function from @sekhmet/vow/mini, which is unchanged (#111)

## [0.5.0] - 2026-11-28

### Added

- poll(vow) reads a vow's state now as a Poll: Ready(value) once resolved, Pending() otherwise (#114)

### Changed

- **BREAKING** Remove fromPromise and FromPromiseOptions: vow no longer depends on @sekhmet/panic. Bridge a promise with a panic runtime's catchUnwind(() => promise) instead, whose rejection is Panicked; classify an expected failure with promise.then(Ok, Err) and flatten it with fromCaught (#114)

## [0.4.0] - 2026-11-20

### Added

- all(vows) joins any number of vows into a vow of every value, in order: the n-ary zip, resolving inside the call when every input already has (#84)

## [0.3.0] - 2026-11-20

### Changed

- **BREAKING** fromPromise's panics is @sekhmet/panic's new PanicRuntime, whose catchUnwind returns an Outcome instead of a Result (#86)

## [0.2.0] - 2026-11-20

### Added

- Add andThen, which chains a step that returns a Vow and stays synchronous when every step is, and a synchronous read of a vow's state: value (Some(value) once resolved, None while pending) and the type guards isResolved and isPending

### Changed

- **BREAKING** fromPromise takes { promise, panics } and resolves its vow inside panics.catchUnwind, so a dependent that throws is reported through the panic runtime's hook instead of escaping as an unhandled rejection (#59)
- **BREAKING** Make Vow covariant in T (Vow<out T>): Pending now holds a subscribe function instead of the array of dependents, so code that matched on Pending's deps gets subscribe
