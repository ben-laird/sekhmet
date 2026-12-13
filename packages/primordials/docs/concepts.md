---
kind: explanation
---

# Concepts

## Access tiers

Everything a Sekhmet package offers sits in one of three tiers:

1. **Ordinary API:** every export path except a `…/subtle` one, and every
   value those paths hand out. Holding a value never grants more than you were
   handed. A representation, such as a snapshot or a trace record, carries no
   capability, and nothing in one can be changed.
2. **Subtle API:** a documented way into low-level structure that you reach
   on purpose: a [struct's params](#why-struct), and a package's optional
   `…/subtle` export. It is public API like any other, under the same
   compatibility rules, only lower-level. A package's guarantees usually hold
   only through ordinary API: "immutable" means immutable unless you write
   through subtle API.
3. **Intrinsics:** the state a package's guarantees rest on, behind
   `#private` fields, closures or a [sealed box](#why-sealer). Only that
   package's own code, in that copy, reaches them.

The promise: nothing a sekhmet package hands you, nor anything reachable from
it by any route (properties, symbol keys, prototypes, `getStructParams`,
Proxies, the functions you pass in), reaches that package's intrinsics, and
nothing exported from a published path does. Importing a file a package
doesn't export, by URL or file path, or patching JavaScript's built-ins before
`@sekhmet/primordials/seal` evaluates, is outside every guarantee. The seal
reads the built-ins it calls as it evaluates, so a patch made later can't
watch a sealer being made or leave a box unfrozen.

JavaScript can't do better without help: a module loader such as Hardened JS
(SES) is the only full enforcement. Without one, nothing tells another Sekhmet
package apart from your code, so a package's intrinsics are its own, shared
with no other package.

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

A struct keeps data out of the way; it doesn't protect it. Its params are
[subtle API](#access-tiers), readable and writable by any code. The key and
`getStructParams` are exported, and `Object.getOwnPropertySymbols` lists the
key. Since it is registered, any code in the program can also name it without
importing this package, in another realm too (an iframe, or Node's `vm`). JSON
has no symbol keys and `structuredClone` drops them, so neither makes a struct
from outside data. For data no other code may touch, use a `#private` field or
a [sealer](#why-sealer).

## Why `sealer`

A package needs somewhere to keep its intrinsics that a value can carry yet no
caller can open. A symbol key won't do, registered or not:
`Reflect.ownKeys` and spread reach it. A `#private` field will, but only the
class that declares it reads it.

`sealer<T>()` gives a package that place. Each call makes a pair of functions
over a private brand of its own: `seal(value)` returns a box, frozen and with
no own properties, and `unseal(box)` returns the value for a box that sealer
made, or `undefined` for anything else. A package makes its sealers at module
load, in a module its export map doesn't list, and never hands them out.
Each value keeps its box in its slot, the registered `sealed` key, put there
by `sealInto`.

```ts
import { assertEquals } from "@std/assert";
import {
	sealed,
	sealer,
	sealInto,
	type Sealed,
} from "@sekhmet/primordials/seal";

interface Kernel {
	readonly deliver: (value: number) => void;
}

const kernels = sealer<Kernel>();

class View {
	// The box's type names what it holds
	declare readonly [sealed]: Sealed<Kernel>;

	constructor(deliver: (value: number) => void) {
		sealInto({ target: this, box: kernels.seal({ deliver }) });
	}
}

const view = new View(() => {});
const box = view[sealed];
// A box built through the constructor a box names, as any code can
const rebuilt: Sealed<Kernel> = Reflect.construct(box.constructor, []);

assertEquals(
	[
		kernels.unseal(box) !== undefined,
		kernels.unseal({ ...view }[sealed]) !== undefined,
		kernels.unseal(new Proxy(box, {})),
		kernels.unseal(rebuilt),
	],
	[true, true, undefined, undefined],
	"the box, and a copy of the value carrying it, should open; a Proxy or a new box should not",
);
```

- **Each sealer is its own.** Another sealer of the same type, in this copy of
  the package or another, opens none of its boxes. A module-level
  `const kernel = sealer()` holds no collection of boxes, so it is no mutable
  state.
- **Nothing made to look like a box opens.** Not a Proxy of a real box, an
  object with its prototype, or a box built through `box.constructor`, which
  is the `Sealed` base class.
- **A copied box grants what holding the value already did.** Spreading a
  value copies the box itself, not what's in it.
- **The slot stays put.** A value is often shared, so whoever holds it must
  not swap its box for one of their own, rebinding it for every other holder.
  `readonly` is TypeScript's alone; `sealInto` defines the slot as a property
  that can't be written, redefined or deleted.
- **`unseal` doesn't panic.** It returns `undefined`, and each package turns
  that into an issue of its own, such as `nun/ForeignView`.
- **Exporting `sealer` exports no sealer.** The mechanism is public; every
  instance stays with the package that made it.

## Why `Subtle` is being retired

`Subtle<T, U>` wraps a `create` function with parameters `U` that produces a
`T`. `useSubtle(subtle, ...params)` calls it; `create` runs on every call, and
nothing is cached. It keeps the creator off the object's named properties,
but it doesn't keep it from anyone: the `subtle` key it is stored under is
exported, so any code reaches the creator without `useSubtle`.

No package uses it, and subtle API is now a [tier](#access-tiers), so it is
slated for retirement
([#357](https://github.com/ben-laird/sekhmet/issues/357)), along with a move of
`getStructParams` and the struct key to `@sekhmet/primordials/subtle`. Both
are breaking changes, made together with a codemod.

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
