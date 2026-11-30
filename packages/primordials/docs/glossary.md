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
- **Struct params** (`getStructParams`): the one value a struct holds, read
  with `getStructParams`. Two instances can share the same params object, so a
  change through one is visible through the other.
- **Struct key** (`struct`): the symbol a struct stores its params under. Code
  reads params through `getStructParams` rather than this key, and assigns it
  only to make two instances share params.
- **Subtle** (`Subtle<T, U>`): a wrapper that keeps a capability, such as a
  controller or an implementation hook, off the public surface of the object
  that carries it. Only code that calls `useSubtle` reaches it.
- **Creator** (`Creator<T, U>`): the function a subtle wraps, taking
  parameters `U` and producing a `T`. It runs on every `useSubtle` call;
  nothing is cached, so it should be pure.
- **Use a subtle** (`useSubtle`): call a subtle's creator with the given
  parameters and return what it builds.
- **Subtle key** (`subtle`): the symbol a subtle stores its creator under,
  read by `useSubtle`.
- **Block** (`block`): run a function and return its result, so a few
  statements can stand where an expression is required, like Rust's block
  expressions.
- **Define** (`define<T>`): return a value unchanged, checked against and
  typed as `T`, to give an inline literal an explicit type without a separate
  declaration.
