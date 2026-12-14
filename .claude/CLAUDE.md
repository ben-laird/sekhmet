# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with
code in this repository.

## Essential Commands

### Running Tests

```bash
# Run all tests
deno test --no-prompt --parallel --allow-env --allow-read --allow-write --allow-run

# Run tests with coverage analysis
deno task gaps

# Run tests for specific package (packages/workflow/ also needs
# --allow-write --allow-run)
deno test packages/enum/

# Run a single test file
deno test packages/enum/src/core/mini/eliminate.test.ts
```

### Code Quality

```bash
# **ALWAYS run this after making changes to verify your work**
CI_AI=true deno task ci

# This runs ALL quality checks:
# - Format and lint with Biome, and deno lint (with the sekhmet/room-to-breathe
#   plugin, scripts/ci/src/lint/: a blank line before each @std/assert
#   assertion and doc-commented constant in *.test.ts; deno lint --fix)
# - Type checking
# - Documentation lint: one run over every package's export set, so a type
#   from a sibling package counts as exported, as it does on JSR; a private
#   type named only in a sealed slot (`readonly [sealed]: Sealed<Kernel>`)
#   is tier 3 by design and skipped (patterns.md, "Access tiers")
# - Publish readiness: README/LICENSE, exports, a @module doc on every
#   published entrypoint, a code example in every published README, no
#   external imports, tests excluded from publish, Given/When/Then
#   comments, tests in the forms their package hands out (test-forms),
#   a should-string message on every assertion (assertion-messages),
#   a docs/glossary.md in every package (glossary), American English
#   spellings in every .ts and .md file, .claude/ docs included
#   (american-english),
#   README/JSDoc import specifiers, no module-level mutable
#   state in atum, nun, schema, seshat and thoth source, no todo from @sekhmet/workflow in package
#   source, no `as` cast in package source beyond the ones
#   scripts/ci/src/readiness/as-casts.ts lists (as-casts) (known failures: scripts/ci/src/readiness/allowlisted.ts;
#   after a migration, `deno task readiness:ratchet` drops fixed entries)
# - Docs Site: assembles the docs site and fails on a dead link between pages
#   (`deno task docs:assemble --check`)
# - JSR publish dry run (fails on slow types)
# - All tests, with coverage (CI: a per-package table on the GitHub job
#   summary; AI mode: totals in the "Coverage Summary" step outputs)

# For manual formatting only (the pinned Biome from deno.json):
deno task fmt
```

**IMPORTANT**: After implementing any feature, fix, or refactor, you MUST run
`CI_AI=true deno task ci` to verify your work passes all checks before
considering the task complete.

**Commit gate**: with the hooks on (`deno task hooks`, which installs shims in
the shared `.git/hooks/` and unsets `core.hooksPath`), each worktree's
`.githooks/pre-commit` refuses a commit whose staged tree has no green
`deno task ci` run (markdown-only commits are exempt unless they touch a code
block `deno test --doc` runs; the hook checks their staged copies with Biome
instead, and `deno task fmt <files>` fixes a refused one). Stage first, run the gate, then commit; never
bypass it with `--no-verify`, and never set `core.hooksPath` (it disables the
shims). See CONTRIBUTING.md, "Commit gate".

**AI Mode (`CI_AI=true`)**: Always use the `CI_AI=true` environment variable
when running CI as an AI agent. This mode outputs structured JSON for
programmatic parsing. Every local run (AI or not) allows a dirty worktree: the
JSR publish dry run passes `--allow-dirty`, so staged changes can be gated
before they are committed; only CI (`CI=true`) requires a clean tree.

**Handling CI Failures**: If CI fails:

- **Analyze the failure**: Test failures, type errors, or lint issues may reveal
  bugs in your implementation OR in existing code
- **Don't assume you're wrong**: CI failures might catch mistakes in the
  original codebase that your changes exposed
- **Fix the root cause**: Whether it's your new code or a pre-existing bug,
  address the actual issue rather than working around it
- **Communicate findings**: If CI reveals issues in existing code, explain what
  you found and what you're fixing

### Package Management

```bash
# Add a new workspace/package
deno task add
```

## Architecture Overview

### Monorepo Structure

This is a **Deno workspace monorepo** for the Sekhmet TypeScript framework
collection. The workspace is defined in the root `deno.json` with packages under
`packages/` and build tools under `scripts/`.

Packages (`packages/`):

- `@sekhmet/atum` (prototype, `"publish": false`): fine-grained,
  SolidJS-style reactivity built from a graph of `@sekhmet/nun` nodes. A
  `realm({ panics, scheduleFlush?, transactions? })` holds what Solid keeps
  in module globals (the reader now, the owner now, the queue of effects),
  so `a.get()` tracks with no module state. `signal` (returns `{ reader, writer }`, as
  nun's `channel` does: a covariant `SignalReader` with `get`/`peek` and a
  contravariant `SignalWriter` with `set`/`update`), lazy `memo` (a
  `SignalReader`; detached when
  unobserved, keeping its cache and the versions it saw, and attached
  again by the next tracked read), `eagerMemo` (a
  `SignalReader` kept warm: owned like an effect, attached while its owner
  lives, refreshed at each flush after a change, a lazy memo once its
  owner ends; P26), `effect` (owned
  by a `root` or another effect's run; `onCleanup` per run; ends
  `Disposed` or `Panicked`, isolated, through `ended`, a `DispatchSignal`
  of `EffectEnd`, a main/mini feature at `@sekhmet/atum/effect-end`),
  `batch` and `untrack`. A reader's read-only `meta.node()` is its cell's
  nun `GraphNode` (each computation reading it is a `Subscriber()`
  listener), and `signal`/`memo` take an optional `label`; atum keeps its
  own source map (`src/edges.ts`). A write pushes `void` marks down nun edges (an
  edge is a nun subscription); reads pull to validate (Clean/Check/Dirty),
  so a diamond runs its effect once per change. A memo whose compute
  throws caches the panic (a `Settled` record's `Panicked`, `src/cell.ts`),
  reported once by the realm's boundary; every read, `peek` included,
  rethrows that same `Panic` without recomputing, until a source changes
  (phase 5, P27 to P31). Effects flush when a write
  outside any transaction returns, or the outermost transaction commits,
  capped at 100 passes, running each queued owner before the effects it
  owns (P25; a child's own run never comes before a queued owner's
  re-run that replaces it). atum hosts its own `@sekhmet/seshat` adapter
  (`src/transaction.ts`): writes join the realm's context (passed as
  `transactions`, or a private one, read with `realm.transactions()`), and under a transaction a write
  enlists its cell (`{ value, version }`), a memo, before a mark or a
  refresh, its cache, version, color and sources, a marked effect its color and queued flag, a new
  subscription an undo entry that closes it, while closes wait for the
  commit; the realm's own participant flushes on commit and trims the
  queue on rollback, so an `Err` or a throw leaves no trace and runs no
  effect. `batch` is a `transact` on the realm's context that returns its
  body's value and rolls back on a throw; an effect's first run joins an
  open transaction (a rollback disposes the effect) or holds the flush. A
  `store({ realm, initial, label? })` (#359, `@sekhmet/atum/store`,
  re-exported from the root) holds a tree of plain data read field by
  field, returning `{ reader, writer }`: `reader.get()` is a read-only
  Proxy view whose property reads track one (node, key) cell each, made on
  the first tracked read and keyed by node lineage, `reader.peek()` the
  frozen snapshot, `reader.meta.node()` the commit channel; the invariant
  `StoreWriter<in out T>`'s `update(recipe)` mutates a copy-on-write
  `Draft`, cloning what's assigned in, then commits pure-then-applied
  under a hold (one flush), enlisting each moved record and changed cell
  in an open transaction (`set` and `reconcile` are store phase 3). Its panics
  carry issues: `atum/RunawayFlush`, `atum/WriteInMemo`,
  `atum/CircularMemo`, `atum/Unowned` (an effect or eager memo with no
  owner), `atum/AsyncEffect` (an effect's body returned a thenable), and
  the store's
  `atum/NotPlainData` (`{ path, found }`), `atum/ReaderWrite`
  (`{ path }`), `atum/DraftEscaped`, `atum/NestedUpdate` and
  `atum/AsyncRecipe`. Its decision
  record is `docs/decisions/atum.md`
- `@sekhmet/breaker` (prototype, `"publish": false`): a circuit breaker on
  `@sekhmet/machine`: `Closed({ failures, era })`, `Open(since)`,
  `HalfOpen(trials)`, with the trip rule, probe rule and clock as
  parameters, and `breaker.guard({ recovery, whenOpen })` over a
  `Recovery`, whose open-state policy answers with a `FailureMode`; a
  guard is a main `Recovery`, settling a main `Vow` of a main `Outcome` of
  a main `Result`.
  `Recovery<T, R, E>` (`./recovery`, a main/mini feature, moved from
  `@sekhmet/issue` until effect's `Effect` covers it): a `Struct` wrapping
  `(value: T) => Vow<Outcome<Result<R, E>>>`; `or`, `orElse`, `firstOf`,
  `retry`, `when`, `fromPromise`. A `Breaker` class at the root, and its
  enums `BreakerState`, `BreakerEvent` and `GuardError` as main/mini
  features (`./state`, `./event`, `./guard-error`); its decision record is
  `docs/decisions/breaker.md`
- `@sekhmet/dispatch`: a typed one-shot signal, `AbortController`/
  `AbortSignal` with a typed value: `DispatchController<T>` (built with a
  `PanicBoundary`, `{ panics }`; `dispatch` returns the value already
  there as an `Option`) and its `DispatchSignal<T>` (`poll`,
  `whenDispatched`, `map`, `zip`, `any`, and bridges to promises, `Vow`
  and `AbortSignal`); classes only, no main/mini split, so it hands out
  main values (`Option`, `Poll`, `Vow`). Its panics are
  `dispatch/Poisoned` and `dispatch/IllegalConstructor`, each caused by
  an issue of that code. Its decision record is
  `docs/decisions/dispatch.md`
- `@sekhmet/effect`: effect system (effects, fibers, continuations, runtime,
  scheduler). Its panics carry issues: `effect/InvalidStepBudget`,
  `effect/NotAContinuation` (a fiber ends `Panicked` with it), and
  `effect/TasksThrew`, the one panic several throwing scheduler tasks leave
  as (a single throw leaves unchanged)
- `@sekhmet/enum`: enum framework plus `option`, `result`, `either`,
  `failure-mode` (`FailedOpen`/`FailedClosed`), `latch`, `poll`, `ordering`
  and `control-flow` built on it, all immutable. `option-slot`
  (`OptionSlot<in out T>`) and `latch-slot` (`LatchSlot<in out A, in out I>`)
  hold an `Option` or a `Latch` and replace it, invariant, with `state()`
  handing out a snapshot and boolean predicates. Its unwraps and assert
  guards panic with an issue as the cause, `enum/UnexpectedVariant` or
  `enum/ForbiddenVariant` (values `UnexpectedVariantInfo` and
  `ForbiddenVariantInfo`), so it depends on `@sekhmet/issue`; every other
  package's enum unwraps go through its `assertIsolated`. Its decision
  record is `docs/decisions/enum.md`
- `@sekhmet/issue`: issues that describe a problem, one main/mini feature
  with no root export: `issue` (`Issue<out T>`, a plain, immutable,
  covariant description: a permanent code, a message, an optional hint and
  docs, and its value `T`, read with `value()`; `wrap` and `render`). A
  cause lives in the value, not a field. `raiseToPanic` throws an issue as
  the cause of a `Panic` named after its code, and `toPanic` returns that
  panic without throwing it; `isIssue` and `readIssue` (a one-read
  snapshot) recognize an issue from any copy by its shape. It depends on
  primordials alone.
  Its decision record is `docs/decisions/issue.md`
- `@sekhmet/job`: named jobs run as a
  dependency graph on promises and `AbortSignal`: `defineJobs(factory)`
  (a context factory building each job's `ctx` from the run's `meta`, with
  a per-job `Cleanup` stack) and `job` (a pure plan, the job's dependency
  list; a `runIf` condition; a typed run),
  `family` (jobs made on the fly, one per key, deduped by identity),
  `runJobs` over a record of roots, the dry run `planJobs`, and
  `JobEnd` with methods (`@sekhmet/job/end`, a main/mini feature).
  Its misuse panics carry issues: `job/NonPlainPlan`,
  `job/UndeclaredGuardRead`, `job/StepAfterFinish`,
  `job/CleanupAfterDispose` and `job/NotDisposable`.
  Its decision record is `docs/decisions/job.md`
- `@sekhmet/lifetime`: RAII on `@sekhmet/dispatch` and `@sekhmet/vow`: a
  `Resource` (the rising edge: `init(input, setup)` and `deinit(value,
  cause)`; `start` returns a `Vow` of an `Outcome` of a `Lifetime`, with
  `Panicked` when `init` panics) and a
  `Lifetime<T, C>` (the falling edge: `Alive → Ending → Ended`, read from
  its `ending` and `ended` signals; one teardown stack of cleanups and
  adopted children, released in reverse acquisition order; `using` and
  `await using`); enums `Phase`, `Registration`, `Adoption` and
  `SetupEnd`, each a main/mini feature structured like `Option`
  (`@sekhmet/lifetime/phase`, `…/registration`, `…/adoption`,
  `…/setup-end`: constructors, predicates, accessors, unwraps; the root
  exports the main classes, not the constructors, since `Phase` and
  `SetupEnd` both have an `Ended`). `Phase`'s and `Registration`'s
  generated mains convert their variant payloads; the rest is classes
  only. Its panics carry issues: `lifetime/NoDisposeCause`,
  `lifetime/AsyncCleanupUnderUsing`, `lifetime/SetupTeardownFailed`
  (`setupTeardownFailedInfo` reads its info by its code) and
  `lifetime/CleanupsFailed`, the one panic several failed cleanups under
  `using` leave as. Its decision record is `docs/decisions/lifetime.md`. It hands out main values: `start`, `value` and `with` (`Vow`,
  `Outcome`, `Option`), and every `EndReport` (a main `Result`) from
  `ended`, `end`, `phase()` and `defer`'s `AfterEnd`
- `@sekhmet/machine` (prototype, `"publish": false`): state machines over
  enums. A `Machine<Spec<S, E, A, R>>` is covariant and the one mutable
  thing, readable only (`state()`, `generation()`, `isBusy()`,
  `isTerminal()`); a `Table` keyed by state kind × event kind replaces its
  immutable snapshot. Its invariant `Writer` (`send`/`sendFrom`), handed
  out once by `machineWithWriter` or the constructor's `withWriter`,
  returns a main `Vow` of a main `Outcome` of a main `Result`
  (`Ok(Ok(transition))`, `Ok(Err(rejection))` or `Panicked`); handlers run under a `PanicBoundary`. `Rejection`
  (`@sekhmet/machine/rejection`) is a main/mini feature structured like
  `Option`; the rest is classes only. Its decision record is
  `docs/decisions/machine.md`
- `@sekhmet/matrix`: `matrix()` builds the Cartesian product of value arrays for
  parameterized tests
- `@sekhmet/nun` (prototype, `"publish": false`): synchronous push streams
  inside one realm. One kernel node (the Nun, never exported) delivers a
  `Signal<T, R = Ending>` (`Next(T) | Ended(Outcome<R>)`, `Next` primary,
  Option-style, main/mini; `Ending` is `Done | Closed({ by })`) in order
  through a trampoline; users hold only its views, a `Sender<in T>` (`send`,
  `done`, `close`) and a `Receiver<out T, out R>` (`channel({ panics })`
  returns `{ sender, receiver }`), each its own `@sekhmet/lifetime`
  `Lifetime`, as is every `Subscription` (status `Active | Ended(Outcome) |
  Unsubscribed`; its `ended`, a one-shot `DispatchSignal`, dispatches its
  `FinalStatus`, `Ended` or `Unsubscribed`, before its cleanups, so a
  supervisor ties a failure to its own sink). A source that can fail sends
  `Result`s, and `failFast` ends at the first `Err` with
  `Ended(Ok(Err(error)))`. A main receiver's ends are main values (main
  `channel`'s `Ending`s, main `failFast`'s `Result`s, and a mini
  receiver's `Ending` and `Result` ends through `Receiver.fromMini`), and main
  `for await` is main `values()`; `Sender` and `Subscription` are
  main/mini, so mini hands out no main value.
  Combinators on the receiver (main/mini): `map`, `filter`, `distinct`,
  `scan`, `firstWhere` (a `Vow` of the first value that passes,
  `Ok(Ok(value))`, `Ok(Err(end))` or `Panicked`), `batch({ size, wait,
  scheduler, flushes })` (non-empty arrays, flushed on each bound and at
  the end), `failFast`, `merge` (array or `{ inputs, onErr }`; an arm is a receiver or
  `{ input, mode: "primary" | "secondary" }`, and the merge ends when its
  primary arms end, letting secondaries go), `debounce`, `through`,
  `stamp`/`unwrap`, the flattens of a `Receiver<Receiver<T>>`,
  `switchLatest` (the newest inner; it unsubscribes from the one it drops,
  never closing it) and `mergeAll` (every inner), which end as `merge`
  does and pass an inner's panic on as a panic, and
  `operator({ source, start })` for your own; only `subscribe` reaches a
  node. Combinators on the sender (main/mini): `preprocess(f)` (a
  contramap), `filter(p)` and `fanOut(targets)`, each a derived sender, its
  own `Lifetime`, whose `done()` and `close()` end only that view; a
  `fanOut` drops a target that refuses and ends with the last one's
  `Ending`. Who's listening is opt-in: a view's
  `Audience`, `observers()` and `presence()` (a receiver of the `Presence`
  enum, `Joined({ count })` / `Left({ count })`, the current count first),
  built once per receiver, sender and operator's sink, read with main's
  `meta.audience()` (a main view's `meta` holds what you read about it,
  never what you do to it) or mini's `audience(view)`; a self-built
  `Sender` takes its `audience`, and `closeWhenUnobserved()` refcounts. The
  event graph is readable: main's `meta.node()` (mini's `graphNode(view)`)
  is a view's node's one `GraphNode` handle of that form
  (`@sekhmet/nun/graph`, main/mini; a node caches one handle per form, and
  each lists `Listener`s and sources of its own form):
  `label` (built-ins name themselves, `"map"`, `"merge"`, …; `channel` and
  `operator` take an optional `label`), `sources()` (an operator's source,
  a merge's arms, a flatten's live inners), `listeners()` (each a `Listener`, `Operator({ node })` or
  `Subscriber()`, a main/mini enum at `@sekhmet/nun/listener`; as many as
  `observers()`) and `ended()`. A handle is a representation, never a way
  in: a frozen object of closures returning plain data or handles, so
  nothing reachable from it subscribes, sends or closes.
  `snapshot({ from, direction, depth? })` walks handles into plain data
  (nodes numbered in walk order, `{ from, to }` links). A sender is no
  node: `graphNode` and `meta.node()` are on receivers and operator sinks
  (a main sender's `meta` is a `Meta`, theirs a `NodeMeta`). A node can
  report to a `Tracer` (`@sekhmet/nun/trace`: `open`, `fact`, `begin`,
  `end`, contravariant in its records), passed as `channel({ panics,
  tracer })` and inherited by operators through the receiver's kernel:
  it opens itself (`Opened`) and wraps each send in a `Sent` span and each
  delivery in a `Delivery` span naming its send (a FIFO of send ids beside
  the mailbox), doing the work itself between `begin` and an `end` in a
  `finally`, so a tracer holds none of it, and records the topology: `Linked`/`Unlinked({ from, to })`
  as a reader on the same tracer attaches and detaches, `Finished({ node
  })`; an optional `identify({ subject, handle })` hears each graph handle
  as it is built. Its records are a `NunRecord` enum
  (`@sekhmet/nun/trace-record`, main/mini) of plain data and ids with a
  `toJSON`; untraced, one
  `undefined` check per send and delivery (R31). The async edge is
  `values({ rejectErr, preventCancel })`, which yields values and holds the
  end in `ended`; a panic rejects the loop. A
  `Scheduler` is always passed in (`realScheduler()`, `VirtualScheduler`).
  A view's intrinsics are sealed (R32, #357): each receiver (in its struct
  params), sender and operator sink holds one box under `sealed`, from
  sealers in the internal `src/kernel/seal.ts`, opened only for that very
  view; every entry point opens its view first, and the kernel hands out a
  frozen feed of closures, never itself. Every receiver, sender and
  subscription nun builds is frozen (R33). Its enum unwraps panic through enum's `assertIsolated`, and its own panics
  carry issues: `nun/InvalidDelay`, `nun/InvalidBatchSize`,
  `nun/InvalidBatchWait`, `nun/InvalidSnapshotDepth`,
  `nun/ForeignView` (a value nun didn't build, or a spread or Proxy of a
  view, handed to an entry point), `nun/BoundarySkippedWork` (a panic
  runtime that settled `Ok` without running nun's work; nun hands a
  runtime only spent-after-one-call closures that return nothing),
  `nun/TracerThrew` (reported, never thrown: a tracer call that
  threw, isolated so the node carries on), and `VirtualScheduler`'s `nun/InvalidAdvance`
  and `nun/RunawayTimeline` (a drive past its task limit; drives are
  `run`, `advanceBy` and their `…Async` forms). Its decision record is
  `docs/decisions/nun.md`
- `@sekhmet/panic`: `Panic` error, `panic()`/`panicWithoutCause()` (all three
  re-exported from `@sekhmet/primordials/panic`, as Rust's `panic!` is in
  `core`: primordials can panic, this package handles panics), a Rust-style
  panic runtime (`definePanicRuntime()`: a reporting hook plus one
  `catchUnwind` boundary returning a `Vow<Outcome>`, no global state; code
  that runs user callbacks takes the narrowed `PanicBoundary`), a metadata
  registry, and `Outcome<T, P = unknown>`
  (`@sekhmet/panic/outcome`, a main/mini feature): `Ok | Panicked`, Rust's
  `thread::Result`, whose ordinary combinators pass a panic through
  untouched; fallible work under a boundary is `Outcome<Result<T, E>>`,
  chained with `andThenOk`. The root is
  the main core (hand-written, not generated): its runtime's `catchUnwind`
  settles a main `Vow` of a main `Outcome`; `./mini` is the mini core.
  APIs take the mini `PanicBoundary`, which both runtimes satisfy.
  Reporting is once per boundary, by identity; no error class is special.
  A throw of anything but a `Panic` is wrapped at the boundary in a
  `Panic (Foreign)` whose `cause` is the thrown value, so `Panicked` always
  holds a `Panic` (typed `unknown`) and even a primitive is reported once.
  The default hook prints an issue cause, rendered, under the report's
  header. Its own panics carry issues: `panic/HookFailure` (a hook that
  throws; `hookFailureInfo` hands out its `HookFailureInfo` as an
  `Option`, main from the root and mini from `./mini`).
  `describeThrown` describes any value as text
  without throwing, for panic messages built from runtime values.
  Its decision record is `docs/decisions/panic.md`
- `@sekhmet/primordials`: foundation primitives (`Struct`, whose params are
  subtle API; `sealer` at `@sekhmet/primordials/seal`, a `Sealer` whose
  `seal` makes a frozen `Sealed` box with no own keys and whose `unseal`
  opens only its own boxes, `undefined` for any other, so a package keeps its
  intrinsics under the registered `sealed` key, a slot `sealInto` fills for
  good; `Subtle`, slated for
  retirement (#357); `block`, `define`, and the `Panic` class with
  `panic()`/`panicWithoutCause()` at `@sekhmet/primordials/panic`); it
  depends on no other package. Its decision record is
  `docs/decisions/primordials.md`, whose decision 3 sets the three access
  tiers: ordinary API, subtle API and intrinsics (patterns.md, "Access
  tiers")
- `@sekhmet/schema`: typed validation and transformation (`Schema<I, O, E>`
  parses under a panic runtime to a `Vow<Outcome<Result<O, E>>>`, all
  main in main; `parseSync` for a sync `Result`), with primitives, composites, an algebra
  (`or`, `brand`, `readonly`, shape reshapers), a Standard Schema bridge, and
  its structure and annotations carried as data (main's `annotation` and
  `customData` read main `Option`s). Its panics carry issues coded
  `schema/…` (`schema/SubclassView` from main's `Schema.fromMiniView`,
  `schema/InvalidDivisor`, `schema/AsyncGuard` and others; the root
  glossary lists them all)
- `@sekhmet/seshat` (prototype, `"publish": false`): synchronous,
  in-memory transactions any resource takes part in. A
  `TransactionContext` (a `Struct`, made by `transactionContext()`; no
  module-level state) holds the stack of open transactions;
  `current(context)` finds the innermost as a main `Option<Transaction>`,
  and `transact({ context, run })` returns a main `Result<T, E>`: `Ok`
  commits, `Err` rolls back and is returned, and a panic rolls back and is
  rethrown untouched (no panic boundary: the propagate rule). Participants
  register with the `Transaction` handle: `onRollback(undo)` (an undo-log
  entry, run in reverse on rollback) and `onCommit(publish)` (a hook, run in
  order once the outermost commits and the stack is empty), and
  `enlist({ key, participant })`, a keyed `Participant` (`rollback`, an
  optional `commit`) whose factory runs once per key per transaction, so
  many writes take one snapshot, and `onSettle(hook)`, cleanup run once the
  outermost settles either way (after commit hooks or the undo log; kept
  through a savepoint's rollback; allowed during a rollback).
  `isRollingBack(context)` says whether an undo log runs. A nested `transact` is a savepoint whose
  `Ok` hands its log and hooks to its parent; the parent's participant
  wins a key they share, and unkeyed hooks append. Its panics carry issues:
  `seshat/RollbackFailed` (undo entries threw; all still ran; its
  `RollbackFailedInfo` holds a `RollbackReason`, `Aborted(err)` or
  `Panicked(payload)`, a main/mini enum at `./rollback-reason`, and the
  failures in run order; `rollbackFailedInfo` reads it as a main `Option`),
  `seshat/CommitHooksThrew` (several hooks threw; one is rethrown
  unchanged), `seshat/SettleHooksThrew` (settle hooks threw; it keeps any
  throw it replaced; `settleHooksThrewInfo` reads its info), `seshat/AsyncBody`, `seshat/NotAResult`, and the misuses
  `seshat/TransactionSettled`, `seshat/NotInnermost` and
  `seshat/WriteDuringRollback` (a registration or `transact` from an undo
  entry: a rollback runs on the stack). Packages above it host their own
  adapters: atum's realm is a participant (atum depends on seshat, never
  the reverse). Its decision record is `docs/decisions/seshat.md`
- `@sekhmet/thoth` (prototype, `"publish": false`): a debug layer for
  `@sekhmet/nun` (atum later, #356): `tracing({ panics, keep?, scheduler? })` returns
  `{ tracer, trace }`, the tracer going to `channel({ panics, tracer })`.
  The `trace` reads `events()`, `mark(label)`, `since(mark)` and
  `receiver()` (a main nun receiver of events from its first `subscribe`
  on, over an untraced channel, drained once no span of its nodes is open
  (quiet is per recorder), or in a task on the optional `scheduler`,
  trampolined, a throwing consumer isolated, closed and dropped once its
  subscriptions have all ended): frozen
  `TraceEvent`s, plain envelopes (`id`, `phase` `"instant" | "begin" |
  "end"`, `parent?` from the span stack, `causes`) around a record enum
  with a `toJSON` (nun's `NunRecord`, or thoth's `ThothRecord`: `Mark`,
  and `End({ of, aborted })` closing a span; `@sekhmet/thoth/record`,
  main/mini), so a trace survives JSON. `trace.idOf(handle)` names a
  graph handle of either form by its subject id (a main `Option`, through
  `identify`), and `graph(events)` (`@sekhmet/thoth/graph`) folds the
  topology records into `{ nodes, links }`. Ids are dense per recorder; it
  hands out main records and holds no module state. Its panics carry
  `thoth/InvalidKeep` and `thoth/NotInnermostSpan` (an `end` naming a
  span that isn't the innermost open). Its decision record is
  `docs/decisions/thoth.md`
- `@sekhmet/vow`: `Vow`, a synchronous promise-like value built on `Enum`;
  the root is the main, method-chaining `Vow` (generated), `./mini` the
  tree-shakable free functions. When dependents throw, `resolve` rethrows a
  single throw unchanged, and several as one `Panic (vow/DependentsThrew)`
  whose issue's value holds them in order. Its
  decision record is `docs/decisions/vow.md`
- `@sekhmet/workflow`: workflow helpers that panic through `@sekhmet/panic`:
  `todo`/`unimplemented`, `unreachable` (compile-time exhaustiveness) and
  the invariant checks `invariant`, `invariantEqual`, `defined` and
  `satisfies`. Each panics through `@sekhmet/issue`'s `raiseToPanic`, with
  an issue as the cause: code `workflow/Todo`, `workflow/Unimplemented`,
  `workflow/Unreachable` or `workflow/Invariant` (the panic is named after
  it), the header as its message, and the typed record (`TodoInfo`,
  `UnreachableInfo`, `InvariantInfo`) as its value. Each info accessor
  (`todoInfo`, `unimplementedInfo`, `unreachableInfo`, `invariantInfo`)
  checks `instanceof Panic`, then the cause issue's code and the value's
  fields, so it works across copies and never throws; it returns a main
  `Option` of the info. Its
  decision record is `docs/decisions/workflow.md`

Scripts (`scripts/`, unpublished):

- `@sekhmet/add`: scaffolds a new workspace from `scripts/add/templates/`
  (`deno task add`)
- `@sekhmet/ci`: runs lint, type check, doc lint, publish readiness, JSR dry run and tests (`deno task ci`)
- `@sekhmet/compat`: runs every package's unit tests on a non-Deno runtime
  (`deno task compat:test <node|bun|chromium|firefox|webkit|workerd>`) through
  a bundled `Deno.test` shim; not part of `deno task ci` (see
  `scripts/compat/README.md`)
- `@sekhmet/compat-smoke`: installs the published packages from JSR on Node,
  Bun, Chromium, Firefox, WebKit or workerd and imports and exercises every
  export path (`deno task compat:smoke <runtime>`; run by
  `.github/workflows/compat-smoke.yml`, never by `deno task ci`)
- `@sekhmet/docs-site`: the VitePress docs site; assembles the root README,
  the root glossary and every package's `README.md` and `docs/*.md` into a sidebar per package,
  grouped by each page's Diátaxis `kind` frontmatter (see CONTRIBUTING.md,
  "Documenting your change"), and renders test files as literate Examples
  pages (root `tests/e2e/` as Scenarios, `tests/integration/` as
  Compositions, each `packages/<pkg>/tests/` in its package's sidebar; their
  doc comment and Given/When/Then comments are published prose; see
  `scripts/docs-site/README.md`) (`deno task docs:dev`, `deno task docs:build`; deployed to GitHub Pages by
  `.github/workflows/docs.yml` with each release run, from the commit it
  released, not on merge; a manual `Docs` run redeploys the newest `main`
  commit with no pending Record, or a `ref` given to it). The deployed build leaves out unpublished
  packages; `docs:dev` passes `--include-unpublished` to preview them locally,
  each page under a "Prototype" banner. A package's decision log is not a guide: it
  lives at `docs/decisions/<package>.md` at the repo root, off the site and
  JSR, linked from the package README's design-record line. Each package's
  `docs/glossary.md` (`kind: reference`) holds its own terms; shared terms
  live in the root glossary, `docs/glossary.md`, which the site publishes
  as a top-level page (`/glossary`) and rewrites relative links to
- `@sekhmet/dv`: the pinned dv release CLI, run frozen (`deno task dv <args>`,
  e.g. `deno task dv add`, `deno task dv status`)
- `@sekhmet/dv-plugin`: the dv plugin that versions and publishes `packages/*`
  to JSR
- `@sekhmet/gen-main`: generates each feature's main (method-chaining)
  `main/mod.ts` from its mini barrel (`deno task gen:main`; `--check` in CI)
- `@sekhmet/playground`: `deno task play:notebook` starts a Jupyter notebook
  in the gitignored `playground/`, and `deno task play:link <target>` links
  `playground/` to a worktree's (or any checkout's) packages for the editor
  (see CONTRIBUTING.md, "Playground")
- `@sekhmet/release`: the release driver `.github/workflows/release.yml` runs
  once a day (cron `7 12 * * *`) and on demand (`workflow_dispatch`), never
  on a merge or push: versions pending Records, tags,
  publishes, and opens GitHub Releases

### Core Design Principles

1. **Primitive-driven development**: Start with simple primitives that compose
   into complex systems
2. **Zero external dependencies**: Only uses Deno standard library (`@std/*`)
   and internal monorepo code
3. **Tree-shakable architecture**: Packages use `main`/`mini` export paths for
   large features; small features use a flat structure (see [patterns.md](patterns.md))
4. **Environment-agnostic**: Code runs in any JavaScript runtime (Deno, Node,
   browser)
5. **ESM-native**: Exclusively uses ES modules

### Package Structure Pattern

Large features use a dual-export `main`/`mini` structure. Small features (one or
two files) use a flat structure with no split. See [patterns.md](patterns.md) for
the full decision guide.

**Large feature (main/mini split):**

```txt
package-name/
├── src/
│   ├── core/
│   │   ├── main/mod.ts    # Full-featured "kitchen sink" exports
│   │   └── mini/          # Tree-shakable individual exports
│   │       ├── mod.ts     # Collects all mini exports
│   │       └── feature.ts # Individual feature export
│   ├── feature1/
│   │   ├── main/mod.ts
│   │   └── mini/
│   └── feature2/
├── deno.json              # Package config with dual export paths
└── mod.ts                 # Top-level re-export
```

**Small feature (flat, no split):**

```txt
package-name/
├── src/
│   └── feature/
│       ├── mod.ts          # Single barrel re-export
│       └── feature.ts      # Implementation
├── deno.json
└── mod.ts
```

**Export path convention**:

- `@sekhmet/package` → full kitchen sink, only where features don't collide
  (enum and primordials have no root export; import a feature subpath)
- `@sekhmet/package/feature` → full feature exports (main/mini or flat)
- `@sekhmet/package/feature/mini` → tree-shakable feature exports (main/mini only)
- `@sekhmet/package/feature/mini/function` → individual functions (main/mini only)

### Key Primitives

**`@sekhmet/primordials`**: Foundation primitives used throughout the monorepo

- `Struct<T>`: tier-2 storage: one value, its params, under the registered
  struct key. Used extensively for type-safe wrappers (mimics Rust structs).
  Its params are subtle API, readable and writable by any code, so never the
  home of a package's intrinsics.
- `getStructParams<T>()`: reads a `Struct<T>`'s params (subtle API).
- `sealer<T>()` (`@sekhmet/primordials/seal`): tier 3's mechanism. Each
  package keeps its sealers private; a value holds one `Sealed` box in its
  `sealed` slot, filled with `sealInto({ target, box })` (never
  `this[sealed] = …`: `readonly` doesn't stop a write), and an entry point
  unseals a caller's value before trusting it (patterns.md, "Access tiers").
- `Panic<T>`, `panic()`, `panicWithoutCause()`: The throw for a broken
  invariant; import them from `@sekhmet/panic` unless the package sits below it.

**`@sekhmet/enum`**: Type-safe enum framework

- Built on `Struct` from primordials
- Represents a collection of variants without unions
- Variants are tuples: `[kind: K]` or `[kind: K, value: V]`
- Key types: `Enum<T>`, `Isolate<T, K>`, `Eliminate<T, K>`, `Split<T>`

### Path Aliases

- `@~/`: Repository root (globally available)
- `@/`: Package-local root (within each package's `deno.json`)

## TypeScript Configuration

This codebase uses **maximum TypeScript strictness**:

```json
{
	"strict": true,
	"exactOptionalPropertyTypes": true,
	"useUnknownInCatchVariables": true,
	"noImplicitOverride": true,
	"noUncheckedIndexedAccess": true,
	"isolatedDeclarations": true
}
```

**Critical**: All code MUST compile with `isolatedDeclarations: true`. This
means:

- All exported functions need explicit return types
- All exported variables need explicit type annotations
- No inferred types on public API boundaries

## Code Style

- **Indentation**: Tabs (configured in Biome and `deno.json`)
- **Quotes**: Double quotes for strings
- **Naming**:
  - `camelCase` for variables and functions
  - `PascalCase` for types and interfaces
  - `SCREAMING_SNAKE_CASE` for constants
- **Spelling**: American English everywhere: docs, comments, identifiers,
  tests and commit messages (readiness `american-english`; CONTRIBUTING.md,
  "American English")
- **Prefer functions over classes** except when needed (like `Struct` or `Enum`)
- **Pure functions over stateful logic**

## Branches and Pull Requests

Sekhmet follows GitHub Flow. `main` is protected by a ruleset: never push to
it, not even a fast-forward. Every change lands through a pull request,
merged by squash or rebase (no merge commits), once these required checks
pass: `ci`, `validate` (dv-validate) and the seven compat `suite (…)` jobs.
The only direct pusher is the release workflow, which pushes the
`chore(release):` commit and tags with the `DV_PAT` secret. A merge releases
nothing by itself: its Records wait on main for the daily or a manual run. See
CONTRIBUTING.md, "Pull Request Process" and "Releasing".

## Commit Convention

Follow **Conventional Commits** with package scopes:

```txt
type(scope): description

feat(@sekhmet/enum): add eliminate function
test(@sekhmet/enum): add exit tests
chore(@sekhmet/enum): add eliminate mini exports
fix(@sekhmet/primordials): correct Struct type inference
```

**Types**: `feat`, `fix`, `test`, `refactor`, `docs`, `chore`, `perf`

**Scopes**: Use package names: `@sekhmet/atum`, `@sekhmet/breaker`, `@sekhmet/dispatch`, `@sekhmet/effect`, `@sekhmet/enum`,
`@sekhmet/issue`, `@sekhmet/job`, `@sekhmet/lifetime`, `@sekhmet/machine`, `@sekhmet/matrix`, `@sekhmet/nun`, `@sekhmet/panic`, `@sekhmet/primordials`, `@sekhmet/schema`,
`@sekhmet/seshat`, `@sekhmet/thoth`, `@sekhmet/vow`, `@sekhmet/workflow`, and `@sekhmet/add`, `@sekhmet/ci`, `@sekhmet/compat`, `@sekhmet/compat-smoke`,
`@sekhmet/dv`, `@sekhmet/dv-plugin`, `@sekhmet/gen-main`, `@sekhmet/playground`,
`@sekhmet/release` for scripts

## Infrastructure Code Conventions

Code in `scripts/`, CI configuration, and other infrastructure has **relaxed
conventions** compared to published packages:

- **No package structure requirements**: Infrastructure code doesn't need to
  follow the `main/`/`mini/` pattern
- **No export conventions**: Scripts don't need dual export paths or specific
  export patterns
- **Backwards compatibility not required**: Breaking changes to internal tooling
  are acceptable
- **Pragmatic over pure**: Use classes, state, or any patterns that make the
  tool easier to maintain
- **Dependencies allowed**: Infrastructure can use external dependencies if they
  improve maintainability
- **TypeScript strictness still applies**: Infrastructure must still compile
  with the global strict TypeScript settings (including `isolatedDeclarations`),
  but the architectural constraints and API design principles for packages don't
  apply

**Still required for infrastructure**:

- Pass `deno task ci` checks (formatting, linting, tests)
- Clear code that future maintainers can understand
- Tests for complex logic
- Conventional commit messages

Infrastructure exists to support package development—optimize for
maintainability and developer experience over architectural purity.

## Adding New Features

When adding new functionality to a package, first decide the structure (see
[patterns.md](patterns.md) — "When to use main/mini split vs. flat structure").

**For features using a main/mini split:**

1. **Add to `mini/` first**: Create the individual export in
   `src/feature/mini/function.ts`
2. **Export from `mini/mod.ts`**: Re-export from the mini barrel file
3. **Regenerate main**: Run `deno task gen:main` (main is generated from mini;
   never edit a generated `main/mod.ts`) and commit it with the mini change
4. **Update package `deno.json`**: Add explicit export path if it's a new mini
   entry point
5. **Write tests**: Place `function.test.ts` next to `function.ts`
6. **Document**: Add JSDoc comments to all exported functions and types, and
   update the README, guides, glossary and decision record of every public
   surface you change in the same PR (CONTRIBUTING.md, "Documenting your
   change")

**For flat features (no main/mini split):**

1. **Create `src/feature/feature.ts`**: Implementation file at the feature root
2. **Create `src/feature/mod.ts`**: Barrel re-exporting from the implementation
3. **Update package `deno.json`**: Add `./feature` and `./feature/feature` export paths
4. **Write tests**: Place `feature.test.ts` next to `feature.ts`
5. **Document**: Add JSDoc comments to all exported functions and types, and
   update the README, guides, glossary and decision record of every public
   surface you change in the same PR (CONTRIBUTING.md, "Documenting your
   change")

## Working with Enums

The `@sekhmet/enum` package is central to the architecture:

- Use `Enum<T>` where `T` is a variant tuple type
- Variants are `[kind: string]` or `[kind: string, value: unknown]`
- Use `Isolate<T, K>` to extract a specific variant by kind
- Use `Eliminate<T, K>` to exclude a specific variant by kind
- Functions like `exit()`, `eliminate()`, `isolate()` operate on enums
- An enum never changes; hold it in a slot (`OptionSlot`, `LatchSlot`) to
  replace it ([patterns.md](patterns.md), "Enums are immutable; slots change")

Example variant definition:

```ts ignore
type MyVariants =
	| [kind: "success", value: string]
	| [kind: "error", value: Error]
	| [kind: "pending"];
```

## Testing Guidelines

- Place unit tests next to source: `feature.ts` → `feature.test.ts`
- Integration tests between a package's own modules go in its `tests/`
  directory and import it through its public `@sekhmet/<pkg>/…` specifiers,
  not `@/`; cross-package ones go in the root `tests/` (an unnamed workspace
  member) and import only `@sekhmet/*` and `@std/*`. Both are excluded from
  publish by the root `publish.exclude` and run in `deno task ci` and
  `deno task compat:test <runtime>`; run them alone with `deno test tests/`
  or `deno test packages/<pkg>/tests/`. Keep helpers in `*.test.ts` files
  for now: readiness reads other files there as package source
  (CONTRIBUTING.md, "Integration tests")
- Use `@std/assert` for assertions
- Import from source using `@/` alias within packages
- Test file naming: `*.test.ts`
- **REQUIRED**: Use Given-When-Then comments in ALL tests to document the test
  structure
- Tests are exemplary: a reader learns the API from them. Incidental setup
  goes into helpers named for their intent (TSDoc, object params; in the test
  file, or `tests/support/` once two root-suite files need one), and the call
  under test stays inline. One short Given per concept, why comments (≤2
  lines) where a line's reason isn't visible, and a `/** … */` file-level doc
  comment before the imports saying what the file shows (and, for an
  integration test, which packages it exercises). Each `// Given:`,
  `// When:` or `// Then:` has a blank line before it unless it opens its
  block: `sekhmet/room-to-breathe` checks that part (`deno lint --fix` adds
  it); review checks the rest (CONTRIBUTING.md, "Tests are exemplary")
- Tests and examples use the forms their package hands out: a mini test uses
  mini values and imports, a main test main ones, and a package with no
  main/mini split is main throughout, as are the root `tests/`. Test tooling
  too: a mini test uses `@sekhmet/matrix/mini` and the mini panic runtime
  (`@sekhmet/panic/mini`). No named imports of the other form either way
  (`Ok as MiniOk`); the one exception is a namespace import of it:
  `import * as mini from "…/mini"` in a main test, or
  `import * as main from` the main entrypoint in a mini test. Readiness
  `test-forms` checks it, with a per-file ratchet in
  `scripts/ci/src/readiness/allowlisted.ts`
- Name magic values: a literal the behavior depends on, or any literal used
  more than once in a test, is a doc-commented `SCREAMING_SNAKE_CASE`
  constant at the top of that test, with blank lines around it. Scope is per
  test; `0`, `1`, `true`, `false`, `""` and `undefined` are exempt unless the
  behavior depends on them. `deno lint`'s `sekhmet/room-to-breathe` checks
  the blank lines in `*.test.ts` (`deno lint --fix` adds them)
- Every assertion passes a should-string as its message
  (`assertEquals(1 + 1, 2, "1 + 1 should equal 2")`), with a blank line
  before it. The position varies: `assert(cond, msg)`,
  `assertEquals(actual, expected, msg)`, but
  `assertThrows(fn, ErrorClass, msgIncludes, msg)` and `assertRejects` take
  it fourth (the third is the error-text matcher). Readiness
  `assertion-messages` checks it, with the same per-file ratchet; see the
  table in CONTRIBUTING.md, "Every assertion says what should hold"
- A test that leaks a timer or an open file fails: the root `deno.json` turns
  on `sanitizeOps` and `sanitizeResources` for every test and doc test,
  except in a linked `playground/` run from inside it. Fix the leak at its
  cause; only a test that leaks on purpose opts itself out, with a why
  comment. They miss fake timers, `AbortSignal.timeout`, suspended fibers and
  unreleased `Lifetime`s, and compat ignores them (CONTRIBUTING.md, "A leaking
  test fails")

### Given-When-Then Structure

Every test MUST include explicit Given-When-Then comments, each with a blank
line before it unless it opens its block:

```ts ignore
Deno.test("feature does something", () => {
	// Given: initial state or setup
	const input = createInput();

	// When: action being tested
	const result = feature(input);

	// Then: expected outcome
	assertEquals(result, expected, "feature should return the expected value");
});
```

**Guidelines**:

- **Given**: Describe the preconditions and test setup
- **When**: Describe the action or operation being tested
- **Then**: Describe the expected result or behavior
- Use these comments even in simple tests for consistency
- Multiple When-Then pairs are acceptable for complex scenarios
- `deno task ci` enforces them on every `Deno.test` and `t.step`; a marker
  covers its block and the steps nested in it (see CONTRIBUTING.md)

## Additional Resources

This directory contains additional reference material for common patterns and
templates:

- **[patterns.md](.claude/patterns.md)**: Detailed implementation patterns
  including enum narrowing, pattern matching, access tiers, struct storage, type
  utilities, error handling, composition patterns, and when to use main/mini
  split vs. flat feature structure
- **[templates.md](.claude/templates.md)**: Quick-reference code templates for
  new features, BDD tests, enum variants, Struct wrappers, JSDoc comments, and
  package structures
- **[CONTRIBUTING.md](CONTRIBUTING.md)**: Contributor-facing guide covering
  package structure tiers, coding standards, testing, and PR process

These files provide concrete examples and can be consulted when implementing
specific features or following established patterns in the codebase.
