# @sekhmet/effect

A small effect system for TypeScript. An `Effect<I, T, E>` describes a
computation that takes an input `I` and either succeeds with `T` or fails with a
typed error `E`. Nothing runs until you `fork` the effect on a `Runtime`, which
runs it on a lightweight **fiber** driven by a **scheduler** you choose. Fibers
can be joined, cancelled (running cleanup), and composed concurrently.

## Install

The package is published on [JSR](https://jsr.io/@sekhmet/effect).

```sh
deno add jsr:@sekhmet/effect
```

For Node.js, Bun and other npm-compatible runtimes, install through JSR's npm
compatibility layer:

```sh
npx jsr add @sekhmet/effect      # npm
pnpm dlx jsr add @sekhmet/effect # pnpm
yarn dlx jsr add @sekhmet/effect # yarn
bunx jsr add @sekhmet/effect     # bun
```

## Example

```ts
import { assertEquals } from "@std/assert";
import { Success } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Ok } from "@sekhmet/enum/result";

// Describe the work
const effect = Success(20)
	.map((n) => n + 1)
	.andThen((n) => Success(n * 2));

// Choose where it runs: a synchronous scheduler runs it to completion now
const runtime = new Runtime({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});

// Run it on a fiber and read the result
const results: unknown[] = [];
fork(runtime, effect).join((result) => results.push(result));

assertEquals(
	results,
	[Ok(42)],
	"the fiber should succeed with the chained value",
);
```

## Main and mini

`effect`, `fiber` and the enums (`continuation`, `effect-error`,
`fiber-error`, `fiber-state`, `scheduler-state`) come in two styles with the
same behaviour: main classes with methods (`@sekhmet/effect/effect`,
`@sekhmet/effect/fiber-error`, …) and tree-shakable free functions
(`@sekhmet/effect/effect/mini`, `@sekhmet/effect/fiber-error/mini`, …). Each
enum has a constructor per variant, `is…` predicates, accessors and the
`expect…`/`unwrap…` set, like `Option` and `Result`:

```ts
import { assertEquals } from "@std/assert";
import { Cancelled, Failed } from "@sekhmet/effect/fiber-error";

assertEquals(Failed("offline").unwrapFailed(), "offline");
assertEquals(Cancelled().isCancelled(), true);
```

Each style hands out its own values, and both read the same fibers. Main's
`fiber.join` and `fiber.joinEffect`, and main `FiberState`'s `complete` and
`unwrapComplete`, give a main `Result` of a main `FiberError`; mini's functions
give mini ones:

```ts
import { assertEquals } from "@std/assert";
import { map, Success } from "@sekhmet/effect/effect/mini";
import { fork, join } from "@sekhmet/effect/fiber/mini";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Ok } from "@sekhmet/enum/result/mini";

const runtime = new Runtime({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
});

const results: unknown[] = [];
join(
	fork(
		runtime,
		map(Success(1), (n) => n + 1),
	),
	(result) => results.push(result),
);

assertEquals(
	results,
	[Ok(2)],
	"the fiber should succeed with the mapped value",
);
```

## Entrypoints

| Entrypoint                        | What it holds                                                                                                                               |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `@sekhmet/effect`                 | everything below (main style), except `Failed` and `Running`: import those from their subpaths                                              |
| `@sekhmet/effect/effect`          | `Effect`, `Success`, `Failure`, `ask`                                                                                                       |
| `@sekhmet/effect/effect-error`    | `EffectError`: `Failed`, `ExceptionOccurred`                                                                                                |
| `@sekhmet/effect/execution`       | `fork`                                                                                                                                      |
| `@sekhmet/effect/fiber`           | `Fiber`, `fork`                                                                                                                             |
| `@sekhmet/effect/fiber-error`     | `FiberError`: `Failed`, `Cancelled`, `Panicked`; and `FiberResult`                                                                          |
| `@sekhmet/effect/fiber-state`     | `FiberState`: `Queued`, `Running`, `Suspended`, `Complete`                                                                                  |
| `@sekhmet/effect/continuation`    | `Continuation`: `Ready`, `Async`, `Deferred`, `Chained`, the steps an effect returns                                                        |
| `@sekhmet/effect/runtime`         | `Runtime`: an effect's input and scheduler                                                                                                  |
| `@sekhmet/effect/scheduler`       | `Scheduler` (`run` new work, `resume` work going on) and the `sync`, `microtask`, `macrotask`, `adaptive`, `throttled`, `batched` schedules |
| `@sekhmet/effect/scheduler-state` | `SchedulerState`: `Idle`, `Scheduled`, `Running`                                                                                            |
| `@sekhmet/effect/concurrency`     | `zip`, `zipWith` and `joinEffect`; `ZipWithParams`; and `JoinedEffect`, the type of what `joinEffect` returns                               |

Every split entrypoint has a `/mini` twin of free functions. `concurrency` and
`execution` have no split, so they hand out main values, as `zip`, `zipWith`,
`joinEffect` and `fork` do at the root; the mini ones are in
`@sekhmet/effect/effect/mini` (`zip`, `zipWith`) and `@sekhmet/effect/fiber/mini`
(`joinEffect`, `fork`), and `@sekhmet/effect/concurrency/concurrency` holds the
mini `zip`, `zipWith` and `joinEffect`.
`execution` has no mini path of its own.

Some values are mini in main too: the `Fiber` that `ctx.fork` starts, what a
`match` on a `FiberState` hands its arms and what its `Queued`, `Running` and
`Suspended` records hold, and the results and continuations inside a
continuation. So are the values the types that main shares with mini name:
`FiberResult`, `Finalizer`, `FiberParams`, `FiberStateVariants`, `EffectFn`,
`EffectResult`, `EffectOutput` and the continuation types
(`AsyncContinuation`, `DeferredContinuation`, `ChainedContinuation`,
`ChainedSteps` and `ContinuationVariants`). `getStructParams` gives those too.

## Learn more

- Guides: [getting started](docs/getting-started.md),
  [concepts](docs/concepts.md), [recipes](docs/recipes.md),
  [choose a continuation](docs/continuations.md) (writing an effect or an
  operator by hand), [testing effects](docs/testing.md) and
  [common mistakes](docs/common-mistakes.md) (look up what you see), also on the
  [docs site](https://ben-laird.github.io/sekhmet/effect/).
- API reference: [jsr.io/@sekhmet/effect](https://jsr.io/@sekhmet/effect).
- Design: the
  [decision record](https://github.com/ben-laird/sekhmet/blob/main/docs/decisions/effect.md)
  keeps the history of the package's design decisions.

## License

MIT. See
[LICENSE.md](https://github.com/ben-laird/sekhmet/blob/main/packages/effect/LICENSE.md).
