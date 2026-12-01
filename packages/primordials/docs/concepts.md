---
kind: explanation
---

# Concepts

## Why `Struct`

A `Struct<T>` stores one value of type `T` under a symbol key instead of a named
property. The data is [not a secret](#not-a-secret) (JavaScript has no way to do that for
a subclass-friendly field), but it stays out of autocomplete, out of the class's
public shape, and out of the way of method names. You reach it deliberately,
with `getStructParams`.

This is the base of every Sekhmet value type:

- `Enum` (from `@sekhmet/enum/core`) is a `Struct<{ variant }>`; the variant
  tuple is its data.
- `OptionSlot` (from `@sekhmet/enum/option-slot`) is a `Struct` holding the
  option it has now, which methods such as `take` replace.
- `Effect` and `Fiber` (from `@sekhmet/effect`) are `Struct`s holding their
  function and their state.

### Sharing params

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

### One key for every copy

An app can load two copies of this package: a lockfile that holds an old
version while something asks for a newer one is enough. So the key is
registered, `Symbol.for("@sekhmet/struct@1")`, and copies that store data the
same way share it. A struct, and so an enum, a vow or an effect, built by one
copy is read by the other's functions.

What sharing doesn't cover:

- **Classes.** `instanceof`, and a class's private fields, belong to one copy.
  `Panic` is the one exception: its `instanceof`
  [knows every copy's panics](#one-panic-across-copies).
- **Types.** TypeScript keeps each copy's `Struct` apart, so a mix it can see is
  a type error, though it runs.
- **`Subtle`.** Its key is each copy's own.
- **0.1.0.** Its struct key is its own too, so it can't read a newer copy's
  structs, nor they its: the reader fails with `Cannot read properties of
  undefined`. A lockfile that holds 0.1.0 can load it beside a newer copy, so
  [update your `@sekhmet` packages together](https://ben-laird.github.io/sekhmet/panic/concepts#update-your-sekhmet-packages-together).
  Keep one copy of the package where you can.

The number in the key is the layout's version, not the package's. The
**layout** is what `Struct` itself stores: the params, exactly as given, in one
own property that can be reassigned. Only a change to that bumps it. Copies
with different numbers don't read each other, so a bump is a breaking change,
released with every package that depends on this one.

The layout stops at the params. Their shape, such as an enum's `{ variant }` and
the tuple in it or a slot's `{ state, accepts }`, belongs to the package that
defines the struct. The key's number couldn't guard it: two versions of
`@sekhmet/enum` can run on one copy of this package, and share its key whatever
its number is. So a package that changes its params' shape makes a breaking
change of its own, even if no type changes: another version reads the wrong
shape, with no error from `Struct`.

### Not a secret

A struct keeps data out of the way; it doesn't protect it. The key and
`getStructParams` are exported, and `Object.getOwnPropertySymbols` lists the
key. Since it is registered, any code in the program can also name it without
importing this package, in another realm too (an iframe, or Node's `vm`). JSON
has no symbol keys and `structuredClone` drops them, so neither makes a struct
from outside data. For data no other code may touch, use a `#private` field.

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
every package that asks for `@sekhmet/primordials` at `^0.1.1` can share a copy
of it, even when an app loads two versions of `@sekhmet/panic`, so long as both
are 0.6.0 or later. Before that, each had a class of its own.

### One `Panic` across copies

An app can still load two copies of this package, and so two `Panic` classes.
`npx jsr add @sekhmet/primordials` on npm, and `bunx` on Bun, do it whenever
another Sekhmet package uses primordials too: they install the one you named
and the one the package asks for in two folders.

So `Panic` has its own `instanceof`. Every panic carries a **mark**: a method
under the registered key `Symbol.for("@sekhmet/panic@1")`, hidden on the class's
prototype, that tells whether a value is a panic its copy built. `value
instanceof Panic` first checks this copy's private brand, and otherwise asks
the value's mark. Everything that tells a panic from another throw asks the
same question: a boundary, `asPanic` and issue's `fromPromise`. A panic from
another copy is therefore kept as is and reported once.

```ts
import { assert, assertFalse } from "@std/assert";
import { Panic } from "@sekhmet/primordials/panic";

class ConfigPanic extends Panic<string> {}

const panic = new ConfigPanic({ message: "bad port", cause: "port" });

assert(panic instanceof Panic, "a subclass's instance should be a Panic");

assertFalse(
	new Panic({ message: "m", cause: null }) instanceof ConfigPanic,
	"a panic should not be an instance of a subclass it wasn't built by",
);
```

- **A subclass keeps the ordinary check.** An instance of one is a `Panic` to
  every copy, but is an instance of the subclass only where it was built.
- **A look-alike isn't a panic:** not a Proxy of one, an object with `Panic`'s
  prototype, a structured clone or a revived JSON object. The mark asks the copy
  that would have built it. No value makes `instanceof Panic` throw.
- **A panic from another realm** (an iframe, Node's `vm`) isn't one either: it
  must be an `Error` of this realm.
- **The mark isn't a secret.** Like the struct key, anyone can name it, so code
  that sets out to forge a panic can.
- **Types stay each copy's own.** A panic that reaches you as `unknown` narrows
  with `instanceof`, but TypeScript won't pass one copy's `Panic` where it wants
  the other's.
- **0.1.1 and earlier have no mark.** Beside one of them, each copy recognizes
  only its own panics. A `@sekhmet/panic` before 0.6.1 doesn't ask the mark, so
  its boundaries still wrap the other copy's panics.
  [Update your `@sekhmet` packages together](https://ben-laird.github.io/sekhmet/panic/concepts#update-your-sekhmet-packages-together).

The number is the version of what one copy may assume of another's panic: the
mark's method, and an `Error` with `id`, `timestamp`, `cause`, `name` and
`check`. Copies with different numbers don't recognize each other's panics, so
a bump is a breaking change.

Nothing a user imports changes. `@sekhmet/panic` re-exports the class and the
functions, and stays the place to import them from, with the
[concepts](https://ben-laird.github.io/sekhmet/panic/concepts) of what a panic is for.
