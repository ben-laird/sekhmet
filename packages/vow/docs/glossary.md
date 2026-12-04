---
kind: reference
---

# Glossary

The terms of `@sekhmet/vow`'s ubiquitous language, each named the way the
code names it. The [concepts](./concepts.md) guide explains how they fit
together. Terms Sekhmet's packages share, such as [`Enum`](../../../docs/glossary.md#enum)
and [variant](../../../docs/glossary.md#variant), [`Option`](../../../docs/glossary.md#option),
[`Result`](../../../docs/glossary.md#result), [`Poll`](../../../docs/glossary.md#poll),
[`Outcome`](../../../docs/glossary.md#outcome), [`Panic`](../../../docs/glossary.md#panic) and the
[panic boundary](../../../docs/glossary.md#panic-boundary), and
[main and mini](../../../docs/glossary.md#main-and-mini), live in the
[root glossary](../../../docs/glossary.md) and aren't redefined here.

## The vow

- **Vow** (`Vow<out T>`): a promise-like value that resolves synchronously.
  It is `Pending` until something resolves it, then `Resolved` with its
  value, and its dependents run inside the call that resolves it, not on a
  later microtask. A vow is covariant in `T`, like a `Promise`.
- **Pending**: the variant of a vow that has no value yet. It holds only a
  `Subscribe` function, never the dependents themselves, which is what makes
  a vow covariant.
- **Resolved**: the variant of a vow that holds its value. A vow has no third
  state: there is no `Rejected`, so a vow cannot fail.
- **Resolver** (`Resolver<T>`): the function that resolves a vow with a
  value. Only its first call has any effect.
- **Executor**: the function `new Vow(executor)` calls with the vow's
  resolver, as with `new Promise`. A vow its executor resolves at once is
  `Resolved` by the time the constructor returns.
- **Resolve once**: the first value a vow is resolved with stays. Later calls
  to its resolver change nothing and notify no dependent again.

## Dependents and resolution

- **Dependent**: a callback registered on a pending vow, which runs once, with
  the value, when the vow resolves. Dependents run in the order they were
  registered; one registered while the vow is resolving joins the end of the
  queue, and one registered after it resolved runs at once.
- **Subscribe** (`Subscribe<T>`): the function a `Pending` vow holds, which
  registers a dependent.
- **Synchronous resolution**: resolving a vow runs every dependent, and every
  vow derived from it, before the resolver returns, so everything downstream
  has settled in one call stack.
- **Derived vow**: a vow made from others by `map`, `andThen`, `zip`,
  `zipWith` or `all`. It resolves inside a dependent of its sources, so it
  follows the same rules as they do at each level.
- **Throwing dependent**: a dependent that throws while its vow resolves. The
  other dependents still run and the vow still resolves; then the resolver
  rethrows a single throw unchanged, keeping its identity, or throws two or
  more as one `Panic (vow/DependentsThrew)`. A derived vow whose mapping
  threw stays `Pending`.
- **`vow/DependentsThrew`**: the code of the issue that causes the panic
  `resolve` throws when two or more dependents threw. Its message is "Several
  dependents threw while a vow resolved.", and its value is a `DependentsThrewInfo` (`{ thrown }`), each
  throw unchanged, in the order the dependents ran.

## Making vows

- **`vowWithResolver()`** (`VowWithResolver<T>`): a pending vow and the
  resolver that resolves it, for a value that arrives later, such as from a
  callback.
- **`resolved(value)`**: a vow already resolved with `value`, to start a chain
  from a value you already have.
- **`all(vows)`**: a vow of every value, in input order, once all resolve.

## Deriving and reading

- **`map`**: a vow of a function of the value.
- **`andThen`**: a vow of the value of the vow a step returns, so a step that
  itself returns a vow gives no vow of a vow.
- **`zip`** and **`zipWith`**: a vow of two vows' values, as a pair or
  combined by a function, once both resolve.
- **`wait`**: the bridge from a vow to a `Promise` of its value, which settles
  on a later microtask even when the vow is already resolved. The bridge the
  other way is `@sekhmet/panic`'s `catchUnwind`.
- **`value`** and **`poll`**: a vow's state read now, never waiting: an
  `Option` (`Some` once resolved, `None` while pending) or a `Poll` (`Ready`
  or `Pending`). A vow has no unwrap: a pending vow has no value to unwrap,
  so sync work reads `poll().expectReady(…)`.
- **`isResolved`** and **`isResolvedAnd`**: type guards that a vow has
  resolved, the second also testing its value with a predicate. A resolved vow
  never changes, so what they narrow stays true.
- **`isPending`**: whether a vow is still pending, as a plain `boolean`. It
  doesn't narrow, since a pending vow can resolve at any time.

## The two forms

- **Main `Vow`** (`@sekhmet/vow`): the method-chaining form, a class
  extending the mini `Vow` with every operation as a method. Every method or
  constructor that returns a vow returns a main one, and `value` and `poll`
  return main `Option` and `Poll`.
- **Mini `Vow`** (`@sekhmet/vow/mini`): the enum alone, with every operation
  a tree-shakable free function taking the vow first (`map(vow, f)`). A main
  vow is a mini vow too, so every mini function accepts it.
- **View** (`Vow.fromMini(vow)`): a main vow over a mini vow's state, sharing
  its resolution and dependents. A main vow converts to itself.
