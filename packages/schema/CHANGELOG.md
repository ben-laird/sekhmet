# Changelog

All notable changes to this Package are documented in this file. The
format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this Package adheres to [Semantic Versioning](https://semver.org/).

## [0.11.0] - 2026-12-08

### Changed

- **BREAKING** parse returns a Vow<Outcome<Result<O, E>>> on @sekhmet/panic's two-variant Outcome (was Vow<Outcome<O, E, unknown>>): Ok with the parse's Result, the output or the expected error, or Panicked when user code in the schema threw. Main's parse hands out a main Outcome of a main Result, whose error is main. A Runner, and so new Schema({ run }), returns the same shape. Read a parse with parsed.unwrap().unwrap() or parsed.unwrap().unwrapErr() in main, or with unwrap and unwrapErr from @sekhmet/enum/result/mini over unwrap from @sekhmet/panic/outcome/mini. parseSync is unchanged. (#311)

## [0.10.0] - 2026-12-04

### Changed

- **BREAKING** The package's panics carry an issue from @sekhmet/issue as their cause, and are named after its code: Panic (schema/UncopyableSubclass) from annotate, (schema/SubclassView) from main's Schema.fromMiniView, which threw a TypeError, (schema/AsyncGuard) from a guard made by is, (schema/InvalidViewKey) from viewed, (schema/MissingToIssue) from toStandard's validate, (schema/InvalidDivisor) from bigint's and number's multipleOf, (schema/AmbiguousWords) from stringbool, and (schema/InvalidWord) from stringbool given a word that isn't a string, which threw a TypeError. The facts the cause held are the issue's value ({ members }, { schema }, { key }, { error }, { divisor }, { words }, { word }); read them with readIssue(panic.cause). The expect… and unwrap… functions of SchemaIssue, SchemaNode and ParseSyncError panic with Panic (enum/UnexpectedVariant), whose issue holds { expected, actual, cause? }, where the cause was the value. A multipleOf divisor that isn't a number or bigint panics without running its conversions. Schema now depends on @sekhmet/issue. (#164)

## [0.9.0] - 2026-12-04

### Changed

- **BREAKING** The package's own panics are Panics, with the same messages, where they were plain TypeErrors and RangeErrors: Panic (UncopyableSubclass) from annotate, (AsyncGuard) from a guard made by is, (InvalidViewKey) from viewed, (MissingToIssue) from toStandard's validate, (InvalidDivisor) from multipleOf and (AmbiguousWords) from stringbool, each with what broke the rule as its cause. A boundary no longer wraps them as Panic (Foreign), and native coercion no longer reads a guard's panic in an input's own conversion as a failed conversion. Check instanceof Panic, its name or its cause where you checked TypeError or RangeError. Main's Schema.fromMiniView still throws a TypeError (#164)

## [0.8.0] - 2026-12-01

### Changed

- **BREAKING** A throw of anything but a Panic in user code run under panics reaches the hook, and a Panicked, as a Panic (Foreign) whose cause is the thrown value: a listener's (dispatch), a parser's, mapping's or rejection's (schema, also what toStandard's validate throws), and a dependent's of a recovery (issue). A foreign throw unwrapped out of one boundary inside a fromPromise repair now settles Panicked, not Err. Update your @sekhmet packages together: under a lockfile that holds @sekhmet/primordials 0.1.0, updating only some loads a second copy of it, and 0.1.0 and a newer copy can't read each other's structs, so a read across them fails with "Cannot read properties of undefined (reading 'variant')" (#164)

## [0.7.0] - 2026-11-30

### Changed

- **BREAKING** Move SchemaIssue to @sekhmet/schema/issue and SchemaNode to @sekhmet/schema/node, each with constructors, predicates, accessors and unwraps; rename every SchemaNode kind with a Node suffix (Opaque() is now OpaqueNode()); the main parse and parseSync hand out main issues through toMainError
- **BREAKING** Rename ParseSyncError's accessor error to parseError, and name every SchemaIssue and SchemaNode accessor after its variant (tooSmall, objectNode)

## [0.6.0] - 2026-11-30

### Changed

- **BREAKING** Move ParseSyncError to @sekhmet/schema/parse-sync-error, with predicates, an error accessor and unwraps; main parseSync hands out the main ParseSyncError

## [0.5.0] - 2026-11-29

### Changed

- **BREAKING** The main annotation and customData from @sekhmet/schema/core now return a main Option (from @sekhmet/enum/option) instead of a mini one, so a read chains: annotation({ schema, key }).unwrapOr(fallback). A main Option subclasses the mini one, so the @sekhmet/enum/option/mini functions still accept it. The mini functions from @sekhmet/schema/core/mini are unchanged, and so, for now, are the Annotation.find and CustomNodeDetails.dataOf statics that core main re-exports, which still return a mini Option (#109)

## [0.4.0] - 2026-11-29

### Changed

- **BREAKING** The main Schema's parse now returns a main Vow (from @sekhmet/vow) of a main Outcome, instead of a mini Vow of a main Outcome, so a parse chains end to end: (await schema.parse({ input, panics }).wait()).unwrap(), or schema.parse({ input, panics }).poll().expectReady("sync"). A main Vow subclasses the mini one, so wait and the other @sekhmet/vow/mini functions still accept it. The mini parse from @sekhmet/schema/core/mini is unchanged (#109)

## [0.3.0] - 2026-11-28

### Changed

- **BREAKING** parseSync(schema, { input, panics }) and is(schema, { panics }) take a required panic runtime, like parse; main's method is schema.parseSync({ input, panics }). A throw while parseSync runs still unwinds to its caller, but what is left of an abandoned async parse now runs under panics: a panic there is reported once and settles Panicked, instead of being caught unreported (#114)
- **BREAKING** Remove schema's own PanicBoundary type: ParseOptions and toStandard take @sekhmet/panic's PanicBoundary (catchUnwind and resumeUnwind). Pass the panic runtime as before. In an async parse, a hook that throws now settles the parse as Panicked, and its failure escapes as an unhandled rejection (#114)

### Fixed

- toStandard's validate no longer catches, reports and resumes a panic in toIssue: toIssue runs where validate's caller waits, so its throw propagates out of validate unreported, for the caller's own boundary. A panic in the parse is still reported and resumed (#114)

## [0.2.0] - 2026-11-20

### Changed

- **BREAKING** parse(schema, { input, panics }) runs under a panic runtime and returns Vow<Outcome<O, E, unknown>>: a throw or rejection in user code is Panicked, an expected failure Err. Potential (Sync, Async, from, mapPotential, PotentialVariants) and parseAsync are removed (use wait(parse(…))); a schema holds a Runner (SchemaParams.run; new Schema({ parse }) or { run }); toStandard takes panics (#84)

## [0.1.1] - 2026-11-18

### Fixed

- Add a module doc to every entrypoint, so each one is documented on JSR
