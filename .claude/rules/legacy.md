---
paths:
  - "packages/**"
  - "scripts/**"
  - "tests/**"
---

# Retired patterns

Sekhmet's older code uses patterns the current standards have retired. Code
nearby is **not** precedent: new code follows the standard, and code you touch
is brought up to it. Do the fix for the function or type you're editing (plus
its direct callers when its signature changes) in a separate
`refactor(scope): modernize …` commit before the feature commit. Anything wider
goes to the tracking issue, not inline. The packages are pre-1.0, so a retired
public API is removed outright, with no alias or shim.

- **Retired:** `runtime.catchUnwindAsync(fn)`, and the sync `catchUnwind`'s "use catchUnwindAsync for promises" rest-parameter guard
  **Use instead:** One `catchUnwind(fn)` for sync and async work: it returns a `Vow<Outcome<T>>`, settled before the call returns when `fn` is sync, and adopts a returned thenable. Read sync work with `expectReady(poll(vow), …)`; wait for async work with `wait`
  **Tracking:** #114

- **Retired:** A package's own alias for a slice of the runtime: `LifetimePanics`, schema's `PanicBoundary` (`Pick<PanicRuntime, "catchUnwind" | "catchUnwindAsync">`), dispatch's `CatchUnwind`, or a whole `PanicRuntime` parameter that only catches
  **Use instead:** `@sekhmet/panic/mini`'s `PanicBoundary` (`Pick<PanicRuntime, "catchUnwind" | "resumeUnwind">`), taken as `panics: PanicBoundary` and passed the runtime itself; the mini type accepts the root's main runtime and a mini one alike (#125). A private `guard` over `catchUnwind` is gone too: call `panics.catchUnwind` and flatten with `fromCaught`
  **Tracking:** #114

- **Retired:** A caught panic as `Result<_, Panic<unknown>>` (lifetime's old `Resource.start`), or as `Err`
  **Use instead:** `Outcome`'s `Panicked(payload: unknown)`, or a variant named `Panicked` with an `unknown` payload in an enum with its own terminal for it. Combinators pass it through; `unwrap` rethrows the payload
  **Tracking:** #114

- **Retired:** `fromPromise({ promise, panics })` from `@sekhmet/vow`
  **Use instead:** `panics.catchUnwind(() => promise)`, whose rejection is `Panicked`; for an expected failure, `catchUnwind(() => promise.then(Ok, Err))`, then `fromCaught`
  **Tracking:** #114

- **Retired:** A package with no main/mini split, or a split package's main, returning a mini `Option`, `Result`, `Poll`, `Vow` or `Outcome`
  **Use instead:** Return the main class, converting once at the public boundary with its `fromMini` (gen-main's `wraps` for a generated main); keep parameters mini (the patterns skill, "What a package hands out"). Done on main for dispatch, lifetime (`value`, `with`, `Resource.start`, and every `EndReport`: `ended`'s, `end`'s, `Phase`'s `Ended` and `Registration`'s `AfterEnd`, through generated main `Phase` and `Registration`), job (`runJobs`, `planJobs`, and the `Succeeded` of main `catchFailure`, through gen-main's return mapper), schema (`parse`, and core main's `annotation` and `customData`), machine (#102, an unpublished prototype: a send is a main `Vow` of a main `Outcome` and `Rejection`) and breaker (#103, an unpublished prototype: a guard is a main `Recovery`, its run a main `Vow` of a main `Outcome`; `state()`, a `Turnaway`'s `state` and `failClosed`'s `FailureMode`) and effect (#277: main `Fiber`'s `join` and `joinEffect`, main `FiberState`'s `…Complete` methods, and the flat `concurrency`'s `zip` and `joinEffect` and `execution`'s `fork`). Done for nun's receiver too (#113): a main channel's ends are main `Ending`s, main `failFast` ends with a main `Result`, and main `for await` is main `values()`; main `Sender` and `Subscription` hand out main `Result`s and statuses, mini's mini ones; and main `Receiver.fromMini` makes a mini receiver's `Ending` and `Result` ends main (#323). Open: schema core main's `Annotation.find` and `CustomNodeDetails.dataOf`, static methods of classes main re-exports unchanged, which still return a mini `Option` (they need gen-main to convert static methods of re-exported classes); and in effect, `ctx.fork`, with no split, which hands out a mini `Fiber` (#249), `match` on a main `FiberState` (#209) and its `Queued`, `Running` and `Suspended` records, main `Continuation`'s functions, and the types main re-exports from mini that name mini classes (`FiberResult`, `Finalizer`, `FiberParams`, `FiberStateVariants`, `EffectFn`, `EffectResult`, `EffectOutput` and the continuation types), so struct params too
  **Tracking:** #109

- **Retired:** A flat enum: a bare `class X extends Enum<…> {}` with no variant constructors, predicates or unwraps, or an exported one with no main class
  **Use instead:** The `Option`/`Result` shape: an exported `…Variants` type, a mini class, a constructor per variant, `self`-first predicates, accessors and the `expect…`/`unwrap…` set (an exception needs a reason in the package's decision record), and, for an exported enum, a main generated with `construct: "variant"`; an unexported one needs no main (the patterns skill, "Every enum is structured like `Option` and `Result`"). Done on main for every enum in #110's scope (#205, #206, #207, #208, #210, #214)
  **Tracking:** #110

- **Retired:** An accessor, predicate or unwrap named after a payload label (`count()`, `expectResidue`, `admission`), or a lowercase variant kind (`success`)
  **Use instead:** The variant's own name: the kind and constructor share one PascalCase name, the accessor is its camelCase form, and predicates and unwraps use it (`isFailedOpen`, `expectBlocked`); a primary variant (Result's `Ok`, JobEnd's `Succeeded`) takes the bare forms. Helpers that span variants may keep their own names. Exceptions: enums that mirror Rust (`ControlFlow`, `Ordering`) and exotic enums (`Vow`), each recorded in its decision record (the patterns skill). Done on main (#226, #228, #231)
  **Tracking:** #110

- **Retired:** gen-main's `constrained` list (only `Recovery.orElse` uses it), which puts the receiver's type parameters first with no defaults
  **Use instead:** `joint`, which declares mini's signature with `self` as `this`, the method's own parameters first and each taken-over one defaulting to the class's (the patterns skill, "Joint type parameters"). `Recovery.orElse` moves and `constrained` is deleted
  **Tracking:** #237

- **Retired:** An enum function that changes the enum it is given (`Option`'s `insert`, `getOrInsert`, `getOrInsertWith`, `replace`, `take`, `takeIf`; `Latch`'s `activate…` and `deactivate…`), or any write to an enum's `variant` (`getStructParams(x).variant = …`)
  **Use instead:** An immutable enum, and a slot that holds it and replaces it: `OptionSlot` and `LatchSlot` (`@sekhmet/enum/option-slot`, `…/latch-slot`), with `state()` handing out a snapshot and boolean predicates (the patterns skill, "Enums are immutable; slots change"). `Vow` is the recorded exception. Open: effect's `FiberState` and `SchedulerState` (#209)
  **Tracking:** #98

- **Retired:** A main method whose types differ from its mini function's: one that keeps the receiver's type and takes the argument's only where it is open ("the receiver decides", `mini.Option<SelfT | Nothing> | mini.Option<Decided<SelfT, ArgT>>`, with `Decided` from the deleted `@sekhmet/enum/decided`), one whose receiver erases parameters by variance or reads them through `readers`, or one fixed to the class's type parameters where mini infers them
  **Use instead:** Mini's own signature with `self` moved to a typed `this`, one signature, which gen-main's `joint` generates: `or<SelfT = T>(this: mini.Option<SelfT>, optionB: mini.Option<SelfT>): Option<SelfT>`, so main infers and joins what mini does (the patterns skill, "Joint type parameters"; enum decision 6). Done for `and`/`andThen`/`or`/`orElse` on `Option`, `Result` and `Effect`. Open (#237): `Outcome`'s `and`, `andThen` and `andThenOk`, still fixed to the class's `P` (its `or` and `orElse` are gone since #311); `Recovery`'s `orElse`, `andThen` and `when`, then deleting gen-main's `constrained`; the terminals and #237's other methods
  **Tracking:** #237

- **Retired:** Narrowing a caught payload to a foreign class, or comparing it with the thrown value (`unwrapPanicked(o) instanceof SyntaxError`, `assertEquals(reported, [error])`), and a package's own wrapper of a foreign throw (lifetime's old `asPanic`)
  **Use instead:** Read `.cause`: a boundary's payload is always a `Panic` (`payload instanceof Panic && payload.cause instanceof SyntaxError`). To name a foreign throw, throw `@sekhmet/panic`'s `asPanic({ thrown, name })` inside the boundary
  **Tracking:** #164

- **Retired:** A generated main conversion that adds behavior to mini's: mapping a returned `Effect` (two fiber steps), or a `Promise` through `.then` (a microtask later)
  **Use instead:** The same behavior in both forms, except for the values handed out (the patterns skill, "What a package hands out"): a hand-written main function, borrowed by the method. Done for effect's `joinEffect` (#277) and nun's `values` (#113). Open: enum's `promiseResult` and `fallibleAsync`, and comparing the other packages' mains
  **Tracking:** #281

- **Retired:** A Sekhmet panic without an issue: `panic({ message, cause: self })`, a bare typed record as the cause, or a plain `throw new Error`/`TypeError`
  **Use instead:** `raiseToPanic(issue, { message? })` (or `toPanic` to hand the panic on) from `@sekhmet/issue`, coded `<package>/<PascalCase>`, with stable issue wording and runtime values only in the panic's message via `describeThrown` (the patterns skill, "Raising a panic: an issue as the cause"). An enum unwrap goes through `assertIsolated`/`assertEliminated`. Done on main for every package in #164's step 4
  **Tracking:** #164

- **Retired:** A fact record named `…Cause` (`TodoCause`, `InvariantCause`) or after its class (`PanicHookFailure`)
  **Use instead:** `<Code>Info`, named after the issue's code (`TodoInfo`, `HookFailureInfo`, `UnexpectedVariantInfo`), exported only when callers read it (panic decision 7, D261 in `docs/decisions/`). Done on main (#164)
  **Tracking:** #164

- **Retired:** A plain `AggregateError` or `SuppressedError` thrown for several failures (a value that composes errors, as job's cleanup does, isn't a throw)
  **Use instead:** One `Panic` whose issue holds the failures in order, coded `<Things><Verb>ed` (`vow/DependentsThrew`, `effect/TasksThrew`, `lifetime/CleanupsFailed`). The engine's own `SuppressedError` under `using` stays. Done on main (#164)
  **Tracking:** #164

- **Retired:** A panic guard that reads a private class brand or a `Panic` subclass (`WorkflowPanic`'s brand)
  **Use instead:** An info accessor (`…Info`) that reads the panic by its issue: `instanceof Panic`, then the cause read once with `readIssue` inside a `try`/`catch`: its code, and the value's `<Code>Info` fields (the patterns skill, "Raising a panic: an issue as the cause"). Done on main (#164, #276; guards became accessors in #346)
  **Tracking:** #164

- **Retired:** A panic guard narrowing to a mini `Issue` (`isTodoPanic`, `isPanicHookFailure`, `isSetupTeardownPanic`: `value is Panic<Issue<…Info>>`, read with `Issue.fromMini(p.cause).value()`)
  **Use instead:** A `…Info` accessor returning a main `Option` of the info, named after the issue's code: `todoInfo(thrown): Option<TodoInfo>`, `hookFailureInfo`, `setupTeardownFailedInfo`; `Some` of the issue's value or `None`, never throwing; mini in a split package, with gen-main or a hand-written main returning the main `Option` (the patterns skill, "Raising a panic: an issue as the cause"; panic decision 9, D263 in `docs/decisions/`). Done on main for workflow, panic and lifetime (#346)
  **Tracking:** #346

- **Retired:** A three-variant `Outcome<T, E, P>` (`Ok | Err | Panicked`), and its Err-channel functions: `fromCaught`, `fromResult`, `intoNested`, `intoResult`, `flattenResult`, `isErr`, `mapErr`, `unwrapErr`, `or`/`orElse`, and the `panic/RuledOutErr` issue
  **Use instead:** `Outcome<T, P = unknown> = Ok(T) | Panicked(P)`; fallible work under a boundary is `Outcome<Result<T, E>>`, which is what `catchUnwind` settles, so there is nothing to flatten. Reach the `Result` through `map` (`o.map((r) => r.mapErr(f))`) or `unwrap` (`o.unwrap().unwrapErr()`), chain a fallible step with `andThenOk`, and read can't-fail work with `intoInner` (panic decision 8, D262 in `docs/decisions/`). Done on main for every package (#311)
  **Tracking:** #311

- **Retired:** A member declared only for the compiler (`declare readonly "~types"?: …`, or any phantom property no runtime value has), and helper types that read it
  **Use instead:** Infer from real members or the class's own type parameters; a type describes the values a program holds at runtime (enum decision 7, 2026-12-02). Done on main for enum's `Result` (#300) and nun's `Receiver` and `Signal` (#113)
  **Tracking:** #237

- **Retired:** An `as` cast in package source (`x as T`; `as const` is no cast), or an overload or lying type guard that hides one
  **Use instead:** Narrowing, a parse, or a fixed type. The one sanctioned kind, a value TypeScript can't relate to its runtime type (a Proxy standing for a `T`), sits in one function with a why comment and an entry in `SANCTIONED_CASTS` (the patterns skill, "The one sanctioned `as`"). Readiness `as-casts` holds each file to its allowance in `scripts/ci/src/readiness/as-casts.ts`; open: the nine `LEGACY_CASTS` in enum, job, matrix and schema
  **Tracking:** #363

- **Retired:** British spellings in docs, comments, identifiers, tests and commit messages
  **Use instead:** American English: color, behavior, canceled, recognize, "the other way around". Readiness `american-english` flags British forms in every `.ts` and `.md` file, `.claude/` docs included (CONTRIBUTING.md, "American English"). Done for every package (#351)
  **Tracking:** #351

- **Retired:** An unexported symbol used as a property key to hide state (nun's `OBSERVE`, `CENSUS`, `AUDIENCE`, `CLOSED`, `TRACER`, `PLACE`), described as out of reach
  **Use instead:** One sealed box per value under the registered `sealed` key, from a sealer the package keeps private (`@sekhmet/primordials/seal`); reflection and spread reach any symbol key (the patterns skill, "Access tiers"). Done for nun (R32, #357); the `hidden-keys` readiness ratchet is still planned (phase 5)
  **Tracking:** #357

- **Retired:** Passing a secret (`GRAPH_KEY`) to a function read off a value the caller supplied, so a substituted value captures it
  **Use instead:** Unseal the caller's value first, raising `<pkg>/Foreign<Thing>` on failure, then call only functions the package created; retire the key (the patterns skill, "Access tiers", rule 3). Done for nun: `GRAPH_KEY` and `nun/ForgedGraphKey` are retired (R32)
  **Tracking:** #357

- **Retired:** A kernel object passing `this`, or anything with write methods, to a callback it can't verify (nun's `into.addSource(this)`)
  **Use instead:** Hand the callback a view made of closures that grants only what it needs (the patterns skill, "Access tiers", rule 4). Done for nun: a node hands out a frozen feed (R32)
  **Tracking:** #357

- **Retired:** `Subtle`/`useSubtle` from `@sekhmet/primordials/subtle`, which claimed only `useSubtle` reaches the creator though its key is exported
  **Use instead:** Nothing: subtle API is a tier, not a class. `getStructParams` and the struct key move to `@sekhmet/primordials/subtle`, and a package may add `@sekhmet/<pkg>/subtle` free functions (primordials decision 3). Planned: phase 5, with a codemod
  **Tracking:** #357

- **Retired:** A `Struct` over state no other copy reads (atum's `RealmState`, seshat's context closures), so `getStructParams` reads and writes a package's guarantees
  **Use instead:** `#private` fields, closures or a sealed box for intrinsics; a `Struct` only for data meant to be shared (tier 2), frozen where a guarantee rests on it. Planned: atum in phase 3, seshat and effect in phase 4
  **Tracking:** #357

- **Retired:** A "documented break-glass" into tier-3 state (thoth's "two tiers")
  **Use instead:** No route to intrinsics: what users may reach is tier-2 subtle API, documented and versioned as public API, and the rest is sealed (primordials decision 3). Planned: thoth in phase 2
  **Tracking:** #357

- **Retired:** A factory with no options and no state whose product is a function (`sync()`, `microtask()`): passed uncalled, it type-checks as its own product (a function with fewer parameters is assignable) and silently does nothing
  **Use instead:** A frozen constant of the product type (`export const sync: ScheduleFn = Object.freeze<ScheduleFn>(…)`), so the uncalled form is the correct one and a call is a type error; keep a factory only when it takes options or builds state. Done for effect's `sync` and `microtask` (#364)
  **Tracking:** #364

When a standard changes or a new lesson retires a pattern, add an entry here
in the same change.
