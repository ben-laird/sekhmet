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
  result as a vow of main values) and `untilCanceled` (an effect that runs
  until its fiber is canceled); and for fake time `settle`, which runs
  every pending `FakeTime` timer with the microtasks between them; and
  `reach` and `reachSettled`, the reach walk a package's access test runs
  from factories of its public values to show none of its intrinsics is
  reached or handed to a probe (#357; `.claude/skills/patterns/reference.md`, "Access tiers";
  a package's test imports it as `@~/tests/support/reach.ts`). They are plain modules with
  TSDoc and a co-located `*.test.ts` each, and import only `@sekhmet/*` main
  forms and `@std/*`, like the tests that use them. For a deferred promise,
  use `Promise.withResolvers()`, or `@sekhmet/vow`'s `vowWithResolver()` for
  a value that settles synchronously.
- `e2e/`: realistic user scenarios across many packages, one scenario per
  file, named for the scenario (`deploy-pipeline.test.ts`). Three center on
  `@sekhmet/effect` (#204):
  - `fiber-request-server.test.ts` (E1): an API server runs each request as
    a fiber on a shared `adaptive` scheduler, with its deps as runtime input.
    A body the schema rejects is a 400, the handler zips two lookups, a
    dispatch timeout ends the request's lifetime and cancels its fiber, and
    shutdown cancels the requests in flight.
  - `import-worker-under-load.test.ts` (E2): an import job runs 1,000
    records, one fiber each, on a `throttled` scheduler while a FakeTime
    probe shows the event loop is still served. A poison record panics only
    its own fiber, a SIGINT stand-in cancels the rest, and a report job lists
    the outcomes.
  - `retry-with-backoff.test.ts` (E3): `orElse` retry recursion with an
    `Async` sleep backoff, a `mapOr` cache fallback, cancellation mid-backoff
    clearing the timer, and stack safety over 10,000 nested retries.

The scenarios and the bugs they confirm are tracked in
[#156](https://github.com/ben-laird/sekhmet/issues/156), and those for
`@sekhmet/effect` in [#204](https://github.com/ben-laird/sekhmet/issues/204).
