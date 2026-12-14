---
kind: reference
---

# Glossary

The terms of `@sekhmet/enum`'s ubiquitous language, each named the way the
code names it. Terms Sekhmet's packages share live once in the
[root glossary](../../../docs/glossary.md), and this page links there rather
than redefining them:

- [**main/mini**](../../../docs/glossary.md#main-and-mini): every feature here
  ships as a mini module of free functions and a main class generated from it.
- [**Panic**](../../../docs/glossary.md#panic): what an unwrap or an assert
  guard does when a value is not the variant it needs.

## The enum model

- **Enum**: the class that holds exactly one variant (`Enum<T>`). `Option`,
  `Result` and the other enums here are its subclasses, each with its own
  variants and constructors.
- **Variant**: one state an enum can be in, a tuple whose first element is
  its kind and whose optional second element is its value (`["Some", 1]`,
  `["None"]`). A union of variant tuples describes every state a type can be
  in.
- **Kind**: the string that names a variant, its tuple's first element
  (`"Some"`, `"Err"`). `unionKinds` reads it, and the type `Kinds<T>` lists
  them.
- **Value**: a variant's payload, its tuple's optional second element. `union`
  reads the value of a narrowed variant, and the type `Values<T>` lists them.
- **Split**: the type that builds a union of variant tuples from a record of
  kinds to payload tuples (`Split<{ Loading: []; Loaded: [rows: number] }>`).
- **Variants type**: the exported union of variant tuples behind an enum
  (`OptionVariants`, `ResultVariants`).

## Narrowing and matching

- **Isolate**: to narrow an enum to one kind (`isolate`) or to any of a set of
  kinds (`isolateAny`); `isolateAnd` also tests the value. The type
  `Isolate<T, K>` is the variants of `T` of kind `K`.
- **Eliminate**: the opposite of isolate, narrowing an enum to every kind but
  the given ones (`eliminate`, `eliminateAll`). The type `Eliminate<T, K>` is
  the variants of `T` not of kind `K`.
- **Refine**: to narrow a variant's value to a subtype (`Refine<T, U>`), as
  `isolateAnd` does when its predicate is a type guard.
- **Guard**: a predicate that narrows: the core `isolate` and `eliminate`
  families and each enum's named guards (`isSome`, `isOk`, `isActive`,
  `isReady`, `isBreak`, `isLt`, …). An enum's guard narrows both the variant
  and the type parameters, so after `isNone` an `Option<number>` is an
  `Option<never>`.
- **Assert guard**: a guard that panics instead of returning `false`
  (`assertIsolated`, `assertAnyIsolated`, `assertEliminated`,
  `assertAllEliminated`). Its panic's cause is an
  [issue](../../../docs/glossary.md#issue): an unexpected variant or a
  forbidden variant.
- **Unexpected variant** (`enum/UnexpectedVariant`, `UnexpectedVariantInfo`): the issue an isolating
  assert guard or an [unwrap](#operations) panics with when the enum is none
  of the kinds it requires. Its value is `{ expected, actual, cause }`: the
  kinds required, as an array, the enum, and the payload of the variant found
  (no `cause` key when that variant holds none).
- **Forbidden variant** (`enum/ForbiddenVariant`, `ForbiddenVariantInfo`): the issue an eliminating
  assert guard panics with when the enum is one of the kinds it rules out.
  Its value is `{ forbidden, actual, cause }`: the kinds ruled out, as an
  array, the enum, and the payload of the variant found (no `cause` key when
  that variant holds none).
- **Match**: to handle every variant. `match(value)(arms)` calls the arm for
  the value's kind with its value and returns what the arm returns.
- **Arms**: the object of one handler per kind that a match takes
  (`MatchArms<T, U>`). It must name every kind left after narrowing, so adding
  a variant makes each non-exhaustive match a type error.
- **One family**: a union of enums that all have the same kinds, whatever
  their type parameters (`Result<X, A> | Result<X, B>`), checked by
  `OneFamily<S>`. `match` reads one family as one enum, here
  `Result<X, A | B>`; a union of two families (`Result<X, A> | Option<B>`) is
  rejected.

## The enums

- **Option**: a value that may be missing, `Some(value)` or `None()`. `maybe`
  converts a nullable value to one.
- **Result**: the outcome of a fallible operation, `Ok(value)` or
  `Err(error)`. `fallible` and `fallibleAsync` capture a function's throw as an
  `Err`.
- **Either**: a value of one of two types where neither side is the error,
  `Left(value)` or `Right(value)`. Unlike a plain `L | R`, it keeps track of
  which side the value came from, and `intoInner` gives the plain union back.
- **FailureMode**: the decision a guard makes when it fails: `FailedOpen(o)`
  lets the request through and `FailedClosed(c)` blocks it. It records which
  mode a guard failed into, not what caused the failure.
- **Fail open, fail closed**: the two failure modes, in the security sense.
  `failedOpen` and `failedClosed` read a side as an `Option`, and `toEither` and
  `fromEither` convert, with `FailedOpen` on the left.
- **Ordering**: the result of a comparison, `Less()`, `Equal()` or
  `Greater()`. The `compare…` functions build one, and `andThen` breaks a tie
  with another.
- **Latch**: where a two-state system stands, `Active(a)` or `Inactive(i)`.
- **Poll**: whether work has finished, `Ready(value)` or `Pending()`; its
  `ready` accessor reads the value as an `Option`.
- **ControlFlow**: whether the caller should go on or exit early,
  `Continue(value)` or `Break(value)`, like Rust's `std::ops::ControlFlow`.

## Slots

- **Slot**: a place that holds an enum value and can change which one, the
  mutable counterpart of an immutable enum. It is invariant, its predicates are
  booleans, and its `state` hands out the value it holds now as a
  [snapshot](../../../docs/glossary.md#snapshot).
- **OptionSlot**: a slot holding an `Option`, filled and emptied with `insert`,
  `getOrInsert`, `getOrInsertWith`, `replace`, `take` and `takeIf`. `optionSlot`
  builds one.
- **LatchSlot**: a slot holding a `Latch`, switched with the `activate…` and
  `deactivate…` functions. `latchSlot` builds one.

## Operations

- **Unwrap**: to take the value out of the variant that holds it, panicking on
  any other (`unwrap`, `expect` with a message, `unwrapErr`, `expectReady`),
  with an [unexpected variant](#narrowing-and-matching) issue as the cause.
  `unwrapOr` takes a default instead, and `unwrapOrElse` computes one lazily.
- **Mutation**: an operation that makes a [slot](#slots) hold another value. Only
  slots mutate: an enum's operations leave it alone and return a new value.
- **Receiver-shaped method**: a main method that exists only for one shape of
  receiver, through a `this` parameter: `flatten` of an `Option<Option<T>>`,
  `transpose` of an `Option<Result<T, E>>`, `intoValue` of a
  `ControlFlow<T, T>`. Calling one on any other receiver is a type error.
- **Open**: what a receiver's type parameter is when the receiver has no value
  of it: `never`, as the error of an `Ok(1)` is.
- **Joint method**: a main method whose receiver and argument share a type
  parameter (`or`, `andThen`), declared as its mini function's signature with
  `self` as `this`, so it infers what mini does: `None().or(Some(1))` is an
  `Option<number>`, and two string-literal errors join into a union.
- **Erased** (`Erased<T>`): a type parameter a function doesn't use, in its
  receiver's place, which nothing is inferred from, so a union of receivers may
  disagree on it: `Result`'s `and` erases the value and its `or` the error,
  and `Option`'s `and` erases the value.
- **`fromMini`**: the static method of each main class that gives a main view
  of a mini value (`Option.fromMini(miniOption)`). The view shares the mini
  value's state, so a main slot writes to the mini slot it views.

## See also

- [Concepts](concepts.md), the model behind these terms.
