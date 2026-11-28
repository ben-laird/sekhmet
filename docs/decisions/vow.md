# Vow design

> The decision record for `@sekhmet/vow`, kept as project history. The user
> docs are the package's [README](../../packages/vow/README.md) and its
> [`docs/`](../../packages/vow/docs/) pages, and the API reference is on
> [JSR](https://jsr.io/@sekhmet/vow/doc).

`@sekhmet/vow` is a synchronous, promise-like value built on `Enum`: a vow is
`Pending` until resolved, then `Resolved` with its value, and its dependents
run inside the call that resolves it.

This record starts with the main/mini split (#111). The decisions are
numbered in the order they were made. Later ones refine or replace earlier
ones; where they do, the earlier text stays, marked _superseded_ with a link
to its successor.

## 1. Vow keeps minimal methods (superseded)

_Superseded by [decision 2](#2-a-main-vow-with-the-full-method-set-111) on
2026-11-28 (#111)._

`Vow` had no main form. Its package had only `src/mini`, and its root
re-exported the mini free functions (`map(vow, f)`, `wait(vow)`), so the
class carried no methods of its own beyond the `Enum` it extends. A main
`Vow` was left for later. This record's text is reconstructed from #111,
which names the decision it supersedes; the earlier decision itself was not
written down in the repository.

## 2. A main Vow with the full method set (#111)

_Decided by the owner on 2026-11-24 (needed now, not later) and 2026-11-28
(the full method set)._

- **`@sekhmet/vow` is the main, method-chaining `Vow`**, a class extending
  the mini `Vow` with every mini function as a method (`map`, `andThen`,
  `zip`, `zipWith`, `wait`, `value`, `poll`, `isResolved`, `isResolvedAnd`,
  `isPending`) and a static `fromMini`, like main `Option` and `Result`. A
  main user never needs to reach for mini.
- **Mini stays the minimal, tree-shakable form**, at `@sekhmet/vow/mini` and
  `@sekhmet/vow/mini/*`.
- **Main is generated from mini by `scripts/gen-main`.** Two gen-main
  additions make that possible: `construct: "executor"`, since `Vow`'s
  constructor takes an executor rather than a variant (a `fromMini` view is
  built with an executor that does nothing, then rebound to the mini vow's
  struct params, so it shares the mini vow's state and dependents); and the
  conversion of a returned interface's fields, so `vowWithResolver` returns
  a main `Vow` in its `VowWithResolver`.
- **Constructors return main vows:** `resolved`, `vowWithResolver`, `all` and
  `new Vow(executor)`. `value` and `poll` return `@sekhmet/enum`'s main
  `Option` and `Poll`, by the rule that a conversion to another feature's
  type returns that feature's main class.
- **Pointing the root at main is a breaking change**: the root no longer
  exports the free functions that became methods. Pre-1.0, that is a minor
  version bump.

Why: #109's rule is that a package with no main/mini split hands out main
values, and `Vow` is the most common of them, since every maybe-async API
returns one. Its root re-exporting mini left no main form to hand out.
