# Changelog

All notable changes to this Package are documented in this file. The
format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this Package adheres to [Semantic Versioning](https://semver.org/).

## [0.9.0] - 2026-12-01

### Changed

- **BREAKING** Ask for @sekhmet/panic ^0.6.0, which is incompatible with the panic asked for before, and panic with its Panic, so a boundary of that release hands on what this package throws instead of wrapping it as a foreign throw. An older panic's instanceof Panic does not match it. Update your @sekhmet packages together: under a lockfile that holds @sekhmet/primordials 0.1.0, updating only some loads a second copy of it, and 0.1.0 and a newer copy can't read each other's structs, so a read across them fails with "Cannot read properties of undefined (reading 'variant')" (#164)

## [0.8.0] - 2026-11-30

### Added

- Give JobEnd the full expect/unwrap set for each variant that holds a payload: expect, unwrap, unwrapOr and unwrapOrElse for Succeeded, the primary variant, as Result has for Ok; expectFailed, unwrapFailed, unwrapFailedOr and unwrapFailedOrElse, and the same for Blocked (mini at @sekhmet/job/end/mini/unwrap, and as methods on the main JobEnd)

## [0.7.0] - 2026-11-30

### Changed

- **BREAKING** Name JobEnd's accessors after their variants: value, error and blockedBy become succeeded, failed and blocked

## [0.6.0] - 2026-11-30

### Added

- Structure JobEvent and GraphError like Option: constructors, predicates, accessors, unwraps and generated mains at @sekhmet/job/event and @sekhmet/job/graph-error

## [0.5.0] - 2026-11-29

### Changed

- **BREAKING** The main JobEnd's catchFailure (from @sekhmet/job/end) now holds a main Result (from @sekhmet/enum/result) in its Succeeded, instead of a mini one, so the caught outcome reads with methods: caught.value().unwrap().isErr(). Failed stays eliminated from its type. Only the Result catchFailure builds changes; the job's own value inside it is untouched. A main Result subclasses the mini one, so the @sekhmet/enum/result/mini functions still accept it. Code that compares it with mini Ok or Err (assertEquals checks the class) must use the main constructors instead. The mini catchFailure from @sekhmet/job/end/mini is unchanged (#109)

## [0.4.0] - 2026-11-29

### Changed

- **BREAKING** Job now hands out main values, so they chain: runJobs resolves to a main Result and planJobs returns one (from @sekhmet/enum/result), as in (await runJobs({ jobs, meta })).unwrap() or planJobs({ jobs }).map(({ jobs }) => [...jobs.keys()]). A main Result subclasses the mini one, so it still passes wherever a mini Result is expected. Code that compares these results with mini Ok or Err (assertEquals checks the class) must use the main constructors instead (#109)

## [0.3.0] - 2026-11-20

### Changed

- **BREAKING** Rename JobOutcome to JobEnd and JobOutcomeVariants to JobEndVariants, and move the @sekhmet/job/outcome export paths to @sekhmet/job/end, freeing "Outcome" for @sekhmet/panic's Outcome; the types Outcomes, NeedOutcomes and OutcomeView become JobEnds, NeedEnds and EndView, while the report.outcomes, outcomes and view.outcome fields keep their names (#87)

## [0.2.0] - 2026-11-19

### Added

- Make meta optional when the metadata accepts undefined
