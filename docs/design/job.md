# Job design

_Each numbered decision below is now its own hu record in
[`docs/decisions/`](../decisions/README.md), scope `job`, listed by its new
id and, in parentheses, the id it had here. This page keeps the rest of the
old decision record: the overview, the groupings and the prose between the
decisions._

> The decision record for `@sekhmet/job`, kept as project history. The user
> docs are the package's [README](../../packages/job/README.md) and its
> [`docs/`](../../packages/job/docs/) pages, and the API reference is on
> [JSR](https://jsr.io/@sekhmet/job/doc).

Status: **Accepted** (2026-11-19). [PR #67](https://github.com/ben-laird/sekhmet/pull/67)
implements decisions 12–15 and releases the package to JSR as `0.1.0` once it
merges (2026-11-19). Until then the package was an unpublished prototype
(`"publish": false`). [#57](https://github.com/ben-laird/sekhmet/issues/57)
stays the tracker; this file is the source of truth for the decisions.

`@sekhmet/job` runs named jobs as a dependency graph, in the style of GitHub
Actions and other CI runners. It is meant for CLIs, scripts and checks,
starting with Sekhmet's own `deno task ci`.

The decisions are numbered in the order they were made. Later ones refine or
replace earlier ones; where they do, the earlier text stays, marked
_superseded_ with a link to its successor.

## Decisions (owner, 2026-11-18)

- [D142](../decisions/D0142-the-ci-runner-model.md) (1): The CI-runner model
- [D143](../decisions/D0143-built-on-the-language-s-own-async-primitives.md) (2): Built on the language's own async primitives
- [D144](../decisions/D0144-dogfooding.md) (3): Dogfooding
- [D145](../decisions/D0145-once-per-run-as-ci-runners-do.md) (4): Once per run, as CI runners do
- [D146](../decisions/D0146-failure-follows-scripts-ci-s-statuses-but-conditions-are.md) (5): Failure follows `scripts/ci`'s statuses, but conditions are code
- [D147](../decisions/D0147-watching-a-run-is-an-event-hook.md) (6): Watching a run is an event hook
- [D148](../decisions/D0148-every-job-has-a-separate-plan-and-run-and-the-plan-is-data.md) (7): Every job has a separate plan and run, and the plan is data (2026-11-18)
- [D149](../decisions/D0149-plans-are-staged.md) (8): Plans are staged
- [D150](../decisions/D0150-data-crosses-jobs-only-through-return-values.md) (9): Data crosses jobs only through return values
- [D151](../decisions/D0151-one-read-only-typed-context-per-run.md) (10): One read-only, typed context per run
- [D152](../decisions/D0152-prototype-review-decisions.md) (11): Prototype review decisions

## Decisions (owner, 2026-11-19)

- [D153](../decisions/D0153-runif-replaces-observer-and-plans-become-pure.md) (12): `runIf` replaces `observer`, and plans become pure
- [D154](../decisions/D0154-typed-results-families-and-front-ends.md) (13): Typed results, families and front ends
- [D155](../decisions/D0155-plans-are-dependency-lists.md) (14): Plans are dependency lists
- [D156](../decisions/D0156-a-context-factory-and-cleanup-with-three-owned-lifetimes.md) (15): A context factory, and cleanup with three owned lifetimes

## Decisions (owner, 2026-11-20)

- [D157](../decisions/D0157-joboutcome-is-renamed-jobend.md) (16): `JobOutcome` is renamed `JobEnd`

## Decisions (2026-11-30)

- [D158](../decisions/D0158-jobevent-and-grapherror-are-structured-like-option.md) (17): `JobEvent` and `GraphError` are structured like `Option`
- [D159](../decisions/D0159-jobend-s-accessors-are-named-after-their-variant-owner.md) (18): `JobEnd`'s accessors are named after their variant (owner decided, 2026-11-30)
- [D160](../decisions/D0160-jobend-gets-the-full-expect-unwrap-set-owner-decided-2026-11.md) (19): `JobEnd` gets the full `expect…`/`unwrap…` set (owner decided, 2026-11-30)

## Decisions (owner, 2026-12-03)

- [D161](../decisions/D0161-misuse-panics-carry-a-job-issue-and-unwraps-go-through-enum.md) (20): Misuse panics carry a `job/…` issue, and unwraps go through enum's guards

## What sets job apart from effect

|             | effect                                 | job                                                                             |
| ----------- | -------------------------------------- | ------------------------------------------------------------------------------- |
| Unit        | a computation (a value you compose)    | a named, observable step of work                                                |
| Composition | `map`, `andThen`, fibers               | a dependency graph through `needs`                                              |
| Concerns    | typed errors, cancellation, scheduling | which jobs ran or were skipped, retries, concurrency limits, progress for a CLI |
| User writes | effect combinators                     | any `async` function                                                            |

Retries and concurrency limits are planned, not built
([open question 2](#open-questions)).

## The first prototype's shape

> **Historical snapshot (2026-11-18).** This is the API of the first
> prototype on `feat/job`, before decision 12. `observer`, staged plans
> (`p.result`, `p.outcome`), `skip()`, array roots, `JobPlan`, and
> `defineJobs<C>()` with `context` (decision 15) are gone. The
> current API is in the [user docs](../../packages/job/README.md).

```ts ignore
const { job } = defineJobs<{
	readonly logger: Logger;
	readonly release: boolean;
}>();

const build = job({
	name: "build",
	plan: (p) => ({ version: p.needs(versionJob) }),
	run: async (t, { version }) => {
		await t.step({
			name: "compile",
			run: async () => {
				/* … */
			},
		}); // reported like Deno.test's t.step
		return { outDir: "dist", version }; // what downstream jobs receive
	},
});

const publish = job({
	name: "publish",
	plan: async (p) => {
		const versioned = await p.result(versionJob); // staged: Result<Readonly<T>, UnmetNeed>
		if (isErr(versioned)) {
			return versioned; // give up: the job ends Blocked by versionJob
		}
		const version = unwrap(versioned);
		return {
			version,
			build: p.needs(build),
			sign: version.startsWith("0.") ? undefined : p.needs(signJob),
		};
	},
	run: async (t, { version, build, sign }) => {
		// handles arrive resolved and Readonly
		if (sign) {
			/* … */
		}
		t.context.logger.info(`publishing ${version} from ${build.outDir}`);
	},
});

// failure()-style observer: declared, so it survives failFast and cancellation
const notify = observer({
	name: "notify",
	plan: async (p) => {
		return isolate(await p.outcome(build), "Failed") ? {} : skip();
	},
	run: async (t) => {
		/* t.signal may already be aborted */
	},
});

const report = await runJobs({
	jobs: [publish, notify], // the roots; everything they need runs once
	context: { logger: console, release: true },
	signal, // optional; cancels the whole run
	failFast: false,
	onEvent: (event) => render(event),
}); // Result<RunReport, GraphError>: a duplicate name or a cycle is an Err, never a throw

const graph = await planJobs({ jobs: [publish, notify], context }); // dry run: plans only
```

Notes on that shape, as recorded then:

- **`p.result` counts as a need once awaited.** If the job didn't succeed,
  the dependent ends `Blocked` (or `Skipped`/`Canceled`) even if the plan
  carries on, and returning the `Err` is the explicit way out. To _react_ to a
  failure, use `p.outcome`, which never blocks. _Superseded by
  [decision 12](../decisions/D0153-runif-replaces-observer-and-plans-become-pure.md)._
- **Plans are plain records with string keys,** checked at compile time and
  guarded at run time. Still true: a plan that isn't a plain object panics
  (`NonPlainPlan`), which only an untyped caller can reach.
- **A job is a value, not a name.** The name is for display and reports, and
  it must be unique within a run. Still true; since
  [decision 13](../decisions/D0154-typed-results-families-and-front-ends.md), identity is
  `(family, key)`.
- **Outcomes are values.** Errors are values in this repo, and a `throw`
  means a panic. The run report gives each job a `JobOutcome`: `Succeeded`,
  with its value; `Failed`, carrying what was thrown or rejected; `Skipped`;
  `Blocked`, naming the jobs that blocked it; `Canceled`. A throw inside a
  body is caught and becomes `Failed`. It is never rethrown.
- **Structs, not classes.** `Job` is a `Struct` (`@sekhmet/primordials`),
  there's no module-level state, and each run is independent.
- **Type inference:** `run`'s second parameter should be inferred from
  `plan`'s return. TypeScript has inferred left to right within an object
  literal since 4.7. The prototype confirms it.

## Open questions

1. ~~**Matrix.**~~ Answered by
   [decision 13](../decisions/D0154-typed-results-families-and-front-ends.md): a matrix is a
   `family` over its cases (`RUNTIMES.map(suite)`), with no dedicated API.
2. **Limits.** A concurrency limit, per-job timeouts (`scripts/ci`'s
   `StepTimeout`), retries, and a timeout on a job's cleanup
   ([decision 15](../decisions/D0156-a-context-factory-and-cleanup-with-three-owned-lifetimes.md)).
3. ~~**Plans as try blocks.**~~ Moot since
   [decision 12](../decisions/D0153-runif-replaces-observer-and-plans-become-pure.md), since
   plans no longer await results. Kept for the record: once `@sekhmet/block`
   (#66) ships, plans could be `async` try blocks, and
   `yield* tried(await p.result(job))` would stand in for the explicit
   `if (isErr(v)) { return v; }`.
4. **Reusing results across runs.** An opt-in cache keyed by the job's
   inputs, like Turborepo or `actions/cache`. Later, if ever.
5. **Generating workflow YAML from a graph.** The built-in `runIf` conditions
   map one-to-one onto GitHub Actions' `if:` and a pure plan's needs onto
   `needs:`, so a graph using only built-ins could be emitted as a workflow
   file (checked like `gen:main`). Custom conditions and values crossing VMs
   don't map. Later, if ever.

Still open from #67 as well: front ends (terminal and web) that consume
events, and porting `scripts/ci` onto job ([decision 3](../decisions/D0144-dogfooding.md)).

## Prior art

- **Branch `@sekhmet/job`** (2 commits, March 2026, 297 behind main): a
  sketch in `packages/job/mod.test.ts`, with `JobEnv<M>`, `job(name, fn)`,
  `ctx.needs`, `ctx.signal`, `ctx.meta`, and `run()` returning
  `{ promise, abort }`. Its `mod.ts` and README were still the untouched
  template.
  - The detached `const job = env.job` loses `this`, so `this.#meta` throws.
    This comes from reading the code; it hasn't been run.
  - The cache is per level, so a job needed at different depths runs twice.
  - A failure doesn't abort its siblings.

  The package started fresh off main rather than rebasing that branch.
- **`scripts/ci`:** the command-based step graph described in
  [decision 3](../decisions/D0144-dogfooding.md).
- **GitHub Actions:** `needs`, `if:` conditions, `continue-on-error`,
  `strategy.matrix`, `fail-fast` and `timeout-minutes`.
