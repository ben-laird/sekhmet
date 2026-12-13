---
kind: reference
---

# Glossary

The terms of `@sekhmet/primordials`'s ubiquitous language, each named the way
the code names it. Terms Sekhmet's packages share, such as
[main/mini](../../../docs/glossary.md#main-and-mini), live in the
[root glossary](../../../docs/glossary.md) and are not redefined here.

- **Struct** (`Struct<T>`): a base class that stores one value of type `T`, its
  params, under a symbol key instead of a named property. The data is not
  hidden, but it stays off the class's public shape; Sekhmet's enums, effects
  and fibers are built on it.
- **Access tiers**: ordinary API, subtle API and intrinsics, each defined in
  the [root glossary](../../../docs/glossary.md#access). A struct's params are
  subtle API; a sealed box holds intrinsics.
- **Struct params** (`getStructParams`): the one value a struct holds, read
  with `getStructParams`. They are subtle API: any code reads and writes them. Two instances can share the same params object, so a
  change through one is visible through the other.
- **Struct key** (`struct`): the symbol a struct stores its params under,
  `Symbol.for("@sekhmet/struct@1")`. It is registered, so copies of the package
  with the same struct layout read each other's structs. Code reads params through `getStructParams` rather than this key, and assigns it
  only to make two instances share params.
- **Struct layout**: what a struct stores: its params, as given, in one own
  property that can be reassigned. Its version is the number in the struct key,
  and changes only when that does. The shape of the params isn't part of it.
- **Sealer** (`sealer<F>()`, `Sealer<F>`): a pair of functions over a
  private brand of its own: `seal` puts a value in a sealed box, and `unseal`
  opens only the boxes that sealer made, returning `undefined` for anything
  else. A package keeps its sealers private; see
  [Sealer](../../../docs/glossary.md#sealer) in the root glossary.
- **Sealed box** (`Sealed<T>`): what `seal` returns, a frozen object with no own
  properties. Only the sealer that made it opens it: not a Proxy of it, a
  forged look-alike, or a box built through its `constructor`.
- **Sealed key** (`sealed`): the registered symbol
  `Symbol.for("@sekhmet/sealed@1")` a value holds its one sealed box under.
  Anyone can name it; it guards nothing, since only the sealer opens the box.
- **Slot** (`sealInto`, `SealIntoParams`): a value's `sealed` property, which
  holds its box. `sealInto({ target, box })` fills it as a property that
  can't be written, redefined or deleted, so no holder of a shared value can
  swap its box; TypeScript's `readonly` alone doesn't stop that.
- **Subtle** (`Subtle<T, U>`): a wrapper around a creator function, called
  with `useSubtle`. It keeps the creator off the object's named properties,
  but hides nothing: its key is exported, so any code reaches the creator.
  Slated for retirement (#357); subtle API is now a tier, not this class.
- **Creator** (`Creator<T, U>`): the function a subtle wraps, taking
  parameters `U` and producing a `T`. It runs on every `useSubtle` call;
  nothing is cached, so it should be pure.
- **Use a subtle** (`useSubtle`): call a subtle's creator with the given
  parameters and return what it builds.
- **Subtle key** (`subtle`): the symbol a subtle stores its creator under,
  read by `useSubtle`. It is exported, and a new symbol in each copy.
- **Block** (`block`): run a function and return its result, so a few
  statements can stand where an expression is required, like Rust's block
  expressions.
- **Define** (`define<T>`): return a value unchanged, checked against and
  typed as `T`, to give an inline literal an explicit type without a separate
  declaration.
- **Panic** (`Panic<T>`): a structured throw for a broken invariant, an `Error`
  with a message, an optional name, a typed cause, a unique id and a
  timestamp. The class lives here and is re-exported by `@sekhmet/panic`,
  whose boundaries catch it; see
  [Panic](../../../docs/glossary.md#panic) in the root glossary.
- **Panic mark**: the method every panic carries under
  `Symbol.for("@sekhmet/panic@1")`, which tells whether a value is a panic its
  copy of the package built. `instanceof Panic` asks it, so every copy with the
  same mark recognizes the others' panics. Its version is the number in the
  key, and changes only when what a copy may assume of another's panic does.
- **Panic source** (`PanicSource<T>`, `PanicSourceBase`): what a panic is built
  from: a message, an optional name and, for `PanicSource`, a cause.
- **`panic`** (`panic(source)`): throw a `Panic` built from a source.
- **`panicWithoutCause`** (`panicWithoutCause(source)`): throw a `Panic` whose
  cause is `null`.
- **Cause** (`cause`, `check`): the typed data behind a panic, the same object
  its source gave; `check` narrows it with a type guard.
- **Id** (`id`): a version 4 UUID drawn when a `Panic` is constructed, unique
  to it.
- **Timestamp** (`timestamp`): the time a `Panic` was constructed.
