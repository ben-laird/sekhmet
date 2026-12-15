---
id: D95
title: 'Operators chain with a fourth continuation, `Chained` (#219)'
status: accepted
date: 2026-11-30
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
aliases: ["effect#7"]
---

# D95: Operators chain with a fourth continuation, `Chained` (#219)

An operator (`map`, `andThen`, …) used to wrap every `Deferred` of the effect
under it in a `Deferred` of its own, and every `Async` in an `Async`. A step of
the outermost operator so called down through every level to the work at the
bottom: a chain n deep cost O(n²) calls and n stack frames, and panicked with a
`RangeError` past a few thousand levels.

An operator now returns `Chained({ firstStep, nextStep })`: run the first step,
then give its result to the next. The fiber regroups a chain nested in the first
step of another, `run (run (work) then f) then g` into `run work, then (f, then
g)`, as it meets it, so the work is always on top and the steps waiting for it
are behind it. A step costs the same few calls at any depth, and the chain of
waiting steps is the fiber's stack, kept on the heap.

The interpreter is `src/continuation/chained.ts`: it only turns continuations
into continuations and never sees a fiber, so it belongs with the enum rather
than in `src/execution`. It is beside `mini/`, not in it, because it is not
part of the API.

**The payload is a function**, `<R>(open: <S, F>(steps: ChainedSteps<S, F, T>)
=> R) => R`, because a `Continuation<T>` says nothing of the types its first
step yields. `Chained(steps)` takes the steps, and `chained`, `unwrapChained`
and the rest of the set give the function. Opening runs nothing: the
interpreter opens first and runs after, so a hand-built one that calls back
twice runs its first step once.

**`ChainedSteps` is declared `<in out S, in out F, out T>`.** The types are
recursive through `Continuation`, so what TypeScript infers depends on which file
it checks first, and in some orders it took steps whose first yields
`number | string` for steps whose next reads only numbers, without a cast.

**What a first step throws reaches the next step as an `ExceptionOccurred`**,
at any step, and so does a broken output: no continuation at all, or one whose
function throws as it is opened. Every waiting step sees it, the innermost
included; before, an output that was no continuation skipped the innermost
operator. A late `resolve` with no continuation also reaches the next step;
before, it threw into the caller of `resolve` and left the fiber suspended. A
throw after `resolve` is still a bug in the effect, and panics the fiber.

**An operator costs two steps, either way**: one for its first step and one for
its next. Before, one that applied cost two and one that passed the result on
cost one: ten `map`s over a `Failure`, or ten `orElse`s over a `Success`, took
12 steps and take 22, and a `mapOr` over a `Failure` took 3 and takes 4. A throw
in an operator under another took 5 and takes 6; one in the outermost operator
took 4 and takes 3, since nothing waits for it and the fiber completes in that
step. At a small fiber step budget, that can change which side of a `zip` fails
first and whether a cancel lands before an effect completes.

Alternatives ruled out:

- _The old interpreter_, operators re-wrapping what is under them: the cost this
  decision removes.
- _An explicit stack in the fiber_ (an array of handlers the fiber pushes and
  pops): operators would need a way to ask the fiber to push, so it changes both
  `Effect`'s function and `Fiber`. A `Chained` is plain data that any effect
  can return.
- _An internal variant_, left out of the public enum: `match` on a
  `Continuation` is exhaustive, and an effect's output is handed to callers
  (`getStructParams(effect)(input, ctx)`), so one that the types leave out would
  turn up there anyway.
- _A payload of operations_ (`{ runFirstStep, chainOutput }`, each already
  closed over the hidden types) instead of the rank-2 function: it hides the
  types as well, but each new use of the steps needs a new operation, and the
  steps themselves can't be read.

Names ruled out: `Bind` and `Bound`, monad jargon that doesn't say what it does;
`Stacked`, which names the mechanism; and a `then` field, because an object with
one is treated as a promise. _Decided by the owner, 2026-11-30 (#219)._

