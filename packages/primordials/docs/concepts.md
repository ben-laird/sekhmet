---
kind: explanation
---

# Concepts

## Why `Struct`

A `Struct<T>` stores one value of type `T` under a symbol key instead of a named
property. The data is not hidden (JavaScript has no way to do that for a
subclass-friendly field), but it stays out of autocomplete, out of the class's
public shape, and out of the way of method names. You reach it deliberately,
with `getStructParams`.

This is the base of every Sekhmet value type:

- `Enum` (from `@sekhmet/enum/core`) is a `Struct<{ variant }>`; the variant
  tuple is its data.
- `OptionSlot` (from `@sekhmet/enum/option-slot`) is a `Struct` holding the
  option it has now, which methods such as `take` replace.
- `Effect` and `Fiber` (from `@sekhmet/effect`) are `Struct`s holding their
  function and their state.

Because the data lives in one object, two class instances can share it. The
generated main classes in `@sekhmet/enum` and `@sekhmet/effect` use this: a main
view of a mini value shares its params, so a change through one is visible
through the other.

```ts
import { assertEquals } from "@std/assert";
import { getStructParams, Struct, struct } from "@sekhmet/primordials/struct";

class Box extends Struct<{ value: number }> {}

const a = new Box({ value: 1 });
const b = new Box({ value: 0 });
b[struct] = getStructParams(a); // b now shares a's params

getStructParams(a).value = 2;
assertEquals(
	getStructParams(b).value,
	2,
	"a change through one struct should be visible through another sharing its params",
);
```

## Why `Subtle`

`Subtle<T, U>` wraps a `create` function with parameters `U` that produces a
`T`. `useSubtle(subtle, ...params)` calls it. Like `Struct`, it keeps a
capability (a controller, an implementation hook) off the public surface of the
object that carries it, so only code that imports `useSubtle` reaches it.
`create` runs on every `useSubtle` call; nothing is cached.

## `block` and `define`

`block(fn)` calls `fn` and returns its result, so a few statements can stand
where an expression is required (a `const` initializer, an argument).
`define<T>(value)` returns `value` unchanged, checked against and typed as `T`;
it gives an inline literal an explicit type without a separate declaration.

## Why `Panic` is here

Rust splits panicking from handling panics. `panic!` is in `core`, so any code
can panic; `catch_unwind` and the panic hook are in `std::panic`, above it.
Sekhmet's layers are the same: the `Panic` class and the functions that throw
it depend on nothing, so they are primordials, and `@sekhmet/panic`, which
needs enum and vow for the `Vow` of an `Outcome` its boundaries settle,
handles what they throw.

That lets a package below `@sekhmet/panic`, such as `@sekhmet/enum`, panic with
the same class the boundaries recognize. It also makes the class one class:
every package that asks for `@sekhmet/primordials` at `^0.1.0` can share a copy
of it, even when an app loads two versions of `@sekhmet/panic`.

Nothing a user imports changes. `@sekhmet/panic` re-exports the class and the
functions, and stays the place to import them from, with the
[concepts](../../panic/docs/concepts.md) of what a panic is for.
