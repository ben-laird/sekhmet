---
id: D156
title: 'A context factory, and cleanup with three owned lifetimes'
status: accepted
date: 2026-11-19
decision-makers: []
scope: job
issues: []
changes: []
resolves: []
supersedes: [D151]
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["job#15"]
---

# D156: A context factory, and cleanup with three owned lifetimes

Owner, 2026-11-19; implemented on `feat/job-context-cleanup`, for `feat/job`
(#67). This supersedes [decision 10](D0151-one-read-only-typed-context-per-run.md).

- **`defineJobs((meta, { job, cleanup }) => ctx)`** replaces the type
  argument. TypeScript infers the metadata type from the parameter's
  annotation and the context type from the return, so it reads as plain JS.
  `runJobs` and `planJobs` take `meta` in place of `context`. The factory is
  synchronous for now.
- **`ctx` is built once per job, lazily, just before its `run`,** so one job
  can't pollute another's context. A dry run never calls the factory, and a
  job that never starts (blocked, skipped, or canceled before it starts)
  never builds one.
- **Plans get `p.meta` only** (no `p.ctx`), so the factory may do real work,
  like opening a db connection, without breaking pure plans. `run` gets
  `r.meta`, `r.ctx`, `r.cleanup`, `r.signal` and `r.step`, and a
  hand-written `runIf` gets `{ meta, canceled, needs }`.
- **The factory gets the job's name,** so a per-job logger prefix comes
  free.
- **Three lifetimes, each with one owner:**
  - `meta` is the caller's: shared resources (a pool) are disposed by the
    caller, e.g. `await using` around `runJobs`;
  - each job has a cleanup stack, given to the factory and to `run` as
    `r.cleanup`;
  - steps get none for now.
- **Disposal:**
  - LIFO, so the factory's resources go last;
  - always runs once `run` settles: succeeded, failed or canceled, with
    `r.signal` possibly already aborted;
  - finishes before the job's terminal event and before its outcome reaches
    a dependent, and `runJobs` resolves only once every stack is disposed;
  - if the factory throws, what it already registered is disposed, and the
    job is `Failed`.
- **A job's return value must not hold its own resources,** since dependents
  receive it after disposal. Data crosses as data
  ([decision 9](D0150-data-crosses-jobs-only-through-return-values.md)).
- **`Cleanup` is job's own narrow interface** (`defer`, `use`, `adopt`), with
  `AsyncDisposableStack`'s names, meaning and positional parameters. The
  runner owns disposal, so there's no `disposeAsync` in job code. It's not
  the native stack because Safari/WebKit lacks it and our compat suite runs
  there; it reads `Symbol.asyncDispose`/`Symbol.dispose` only where the
  runtime defines them, with no polyfill. Registering once disposal has
  started is a misuse and panics. It can be swapped for the native one, or
  moved to #68, later.
- **A cleanup that throws makes the job `Failed`.** If the body also threw,
  both errors are kept with `SuppressedError` semantics (`error` is the
  cleanup's, `suppressed` the earlier one), and several cleanup errors chain
  the same way. The global `SuppressedError` is used where it exists, and a
  local error of the same shape (`name: "SuppressedError"`, `error`,
  `suppressed`) elsewhere, with no global polyfill. The verdict and
  `continueOnError` apply as for any `Failed`; a canceled body whose
  cleanup throws is `Failed` too.
- **As built:**
  - `meta` is required, as `context` was. A factory that takes no parameter
    infers `unknown` metadata, so `defineJobs(() => ({}))` with
    `meta: null` is the shape of a graph that needs none.
  - **Update, 2026-11-19 (0.2.0, #57):** `meta` is optional in `runJobs`
    and `planJobs` when every root's metadata type accepts `undefined`, so
    `defineJobs(() => ({}))` runs with `runJobs({ jobs })`, and an omitted
    `meta` reaches plans, the factory and `run` as `undefined`. It's an
    overload, so `meta: null` still compiles and `M` is still inferred
    `unknown`; a metadata type that rejects `undefined` keeps it required.
  - The factory runs inside the job's body, after its `Started` event, so a
    factory throw reports `Started`, then `Finished` with `Failed`.
  - Misuse panics are `CleanupAfterDispose` and `NotDisposable` (`use` with
    a value that has neither dispose method), with a `CleanupMisuseCause`.
- **Open:** a cleanup that hangs has no timeout yet
  ([open question 2](../design/job.md#open-questions)); async factories; step-level cleanup;
  whether the factory should see the run's signal.

