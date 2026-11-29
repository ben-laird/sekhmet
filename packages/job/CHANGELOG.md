# Changelog

All notable changes to this Package are documented in this file. The
format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this Package adheres to [Semantic Versioning](https://semver.org/).

## [0.4.0] - 2026-11-29

### Changed

- **BREAKING** Job now hands out main values, so they chain: runJobs resolves to a main Result and planJobs returns one (from @sekhmet/enum/result), as in (await runJobs({ jobs, meta })).unwrap() or planJobs({ jobs }).map(({ jobs }) => [...jobs.keys()]). A main Result subclasses the mini one, so it still passes wherever a mini Result is expected. Code that compares these results with mini Ok or Err (assertEquals checks the class) must use the main constructors instead (#109)

## [0.3.0] - 2026-11-20

### Changed

- **BREAKING** Rename JobOutcome to JobEnd and JobOutcomeVariants to JobEndVariants, and move the @sekhmet/job/outcome export paths to @sekhmet/job/end, freeing "Outcome" for @sekhmet/panic's Outcome; the types Outcomes, NeedOutcomes and OutcomeView become JobEnds, NeedEnds and EndView, while the report.outcomes, outcomes and view.outcome fields keep their names (#87)

## [0.2.0] - 2026-11-19

### Added

- Make meta optional when the metadata accepts undefined
