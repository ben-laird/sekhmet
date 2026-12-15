---
id: D97
title: 'Main fibers hand out main results and errors (#109, #277)'
status: accepted
date: 2026-12-01
decision-makers: []
scope: effect
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["effect#9"]
---

# D97: Main fibers hand out main results and errors (#109, #277)

Main `Fiber`'s `join` hands its callback a main `Result` of a main
`FiberError`, and `joinEffect` is an effect that fails with a main
`FiberError`. Main `FiberState` does the same wherever it hands out a complete
fiber's result: `complete`, `isCompleteAnd`'s predicate, `expectComplete` and
the `unwrapComplete` set. Before, all of them handed out mini ones, against
#109's rule, and main users converted by hand
(`Result.fromMini(result).mapErr(FiberError.fromMini)`). Mini is unchanged, and
a mini reader of the same fiber still sees mini values. Parameters stay mini: a
`Finalizer`, a fallback, a `Complete`'s result. _Decided by the owner,
2026-12-01 (#277)._

**Only the `Result` and `FiberError` that effect builds are converted.** The
effect's own value and typed error, inside them, are the user's, so a mini enum
there stays mini.

**Now, rather than with #249.** #249 replaces `FiberError` with `FiberEnd`, so
main users see a second break then. Waiting would have left the guides in #260
and #261 teaching the conversion by hand. _Decided by the owner, 2026-12-01
(#277)._

**`ctx.fork` waits for #249.** `Runtime` and the `ctx` an effect receives have
no main/mini split, so one `ctx.fork` serves both forms and hands out a mini
`Fiber`, which main users wrap (`Fiber.fromMini(ctx.fork(…))`). Whether to split
it, or to hand out main there, goes with #249's rework of `ctx.fork`. _Decided
by the owner, 2026-12-01 (#277)._

**The flat `concurrency` and `execution` hand out main values too.** They have
no split, so #109's rule gives them main ones: `zip` and `joinEffect` return a
main `Effect`, and `fork` a main `Fiber`, at their entrypoints and at the root,
whose `fork` already was. The implementations stay mini, in `concurrency.ts` and
`execution.ts`, and mini's barrels import those files, so a mini import bundles
as before (to the same bytes, but for some 30 more with `joinEffect`, whose wait
is now shared). No export path is added or removed:
`@sekhmet/effect/concurrency/concurrency` is the mini file, as it was, and the
mini `fork` is `@sekhmet/effect/fiber/mini`'s, which bundles alone to within a
few bytes of what `@sekhmet/effect/execution` did, so `execution` gets no mini
path. _Decided by the owner, 2026-12-01 (#277)._

**Main's bundles grow,** since main `Fiber` and `FiberState` now use the main
`Result` and `FiberError` classes, and methods can't be shaken off a class. Of
the 7.7 kB that `…/fiber` grew by, `Result` is 4.9 (the main `Option` it converts
to included) and `FiberError` 2.8. In
bytes, for `import * as m` of an entrypoint unless it says otherwise, bundled with
`deno bundle --minify --platform browser` (Deno 2.9.8), before
(97e75ec6) and after:

| Entrypoint                 | Before |  After |
| -------------------------- | -----: | -----: |
| `@sekhmet/effect`          | 27,226 | 27,558 |
| `…/fiber`                  |  7,441 | 15,193 |
| `…/fiber`, `{ fork }`      |  7,305 | 15,057 |
| `…/fiber-state`            | 10,601 | 12,598 |
| `…/concurrency`            |  2,497 | 12,400 |
| `…/execution`              |  3,592 | 15,181 |
| `…/fiber/mini`             |  4,483 |  4,513 |
| `…/fiber/mini`, `{ fork }` |  3,481 |  3,481 |

**What main still hands out as mini:**

- `ctx.fork`'s `Fiber`, until #249.
- What a `match` on a main `FiberState` hands its arms, until #209 (below).
- `FiberState`'s `Queued`, `Running` and `Suspended` records, which hold a mini
  `Effect`, `EffectOutput` and `Finalizer`s.
- Main `Continuation`'s functions: an `Async`'s `resolve` takes a mini
  `Continuation`, a `Deferred` or a `Chained`'s steps return one, and a
  `nextStep` is handed the mini `EffectResult` the fiber builds for a throw.
- The types main re-exports from mini, which name mini classes: `FiberResult`,
  `Finalizer`, `FiberParams` (its `fiberState`), `FiberStateVariants`, `EffectFn`
  (the continuation it returns), `EffectResult`, `EffectOutput`,
  `AsyncContinuation`, `DeferredContinuation`, `ChainedContinuation`,
  `ChainedSteps` and `ContinuationVariants`; and so what `getStructParams` gives
  for a main `Fiber`, `FiberState`, `Effect` or `Continuation`.

**`joinEffect` takes the steps mini's does.** gen-main converts a returned
`Effect` by mapping it, and an operator costs two steps (decision 7): waiting on
a complete fiber took 5 steps where mini's takes 3, which changed which of two
fibers ends first at step budgets of 1 to 4. So main's is written by hand, in
the `concurrency` entrypoint, and converts as the fiber completes, through main
`join`; `Fiber`'s method is that function, borrowed. Its return type is the
exported alias `JoinedEffect<T, E>` (since
[decision 10](D0098-joineffect-is-generic-in-its-input-258.md),
`JoinedEffect<T, E, WaiterI>`), which the owner kept (2026-12-01): spelled
out, gen-main would import main's types under mini's names. Both forms share the step
that waits (`await-result.ts`), and tests compare their steps and their order.
Accepting the two steps was decided and reversed the same day. _Decided by the
owner, 2026-12-01 (#277)._

It is the first case of a rule for every package: main and mini behave the same,
except for the values they hand out, which is the documented difference, since
any observable behavior will be depended on by someone (Hyrum's law). _Decided by
the owner, 2026-12-01 (#281)._ `.claude/skills/patterns/reference.md`, "What a package hands out",
says how it applies; #281 tracks comparing the other packages' mains, and enum's
`promiseResult` and `fallibleAsync`, which break it today.

What follows from converting what main hands out, all of it the documented
difference:

- **A fiber holds main `join`'s callback inside an adapter**, so the finalizers
  in a `FiberState`'s record aren't the functions main's `join` was given.
- **Each read is a new `Result`.** A result main hands out equals another read's
  but isn't the same object, and neither is a main fallback given to
  `unwrapCompleteOr`.
- **`match` on a main `FiberState` still hands its `Complete` arm the mini
  result**, as its types say. A state changes in place (decision 3), so the
  payloads a main enum converts when it is made would miss the result that
  arrives later. It can change once #209 makes the state immutable.

