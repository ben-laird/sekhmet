# Workspace tests

The root `tests/` member holds the tests that exercise more than one package,
through each package's public main `@sekhmet/*` entrypoints (see
CONTRIBUTING.md, "Integration tests").

- `integration/`: two or three packages working together, one scenario per
  test, in a file named for the packages it crosses
  (`job-on-lifetime.test.ts`, `schema-to-issue.test.ts`). The `effect-*`
  files cross `@sekhmet/effect` with lifetime, dispatch, panic, vow and job
  (#204).
- `support/`: shared helpers for those tests (`support/mod.ts`): a recording
  panic runtime, a fake clock and `untilAborted`, and for effect fibers
  `effectRuntime` (a runtime on a chosen schedule), `fiberToVow` (a fiber's
  result as a vow of main values) and `untilCancelled` (an effect that runs
  until its fiber is cancelled). They are plain modules with
  TSDoc and a co-located `*.test.ts` each, and import only `@sekhmet/*` main
  forms and `@std/*`, like the tests that use them. For a deferred promise,
  use `Promise.withResolvers()`, or `@sekhmet/vow`'s `vowWithResolver()` for
  a value that settles synchronously.
- `e2e/`: realistic user scenarios across many packages, one scenario per
  file, named for the scenario (`deploy-pipeline.test.ts`).

The scenarios and the bugs they confirm are tracked in
[#156](https://github.com/ben-laird/sekhmet/issues/156), and those for
`@sekhmet/effect` in [#204](https://github.com/ben-laird/sekhmet/issues/204).
