# @sekhmet/primordials

The small building blocks the other Sekhmet packages are made of:

- `@sekhmet/primordials/struct`: `Struct`, a base class that keeps its data
  behind a symbol, and `getStructParams` to read it. A struct's params are
  subtle API: any code can read and write them.
- `@sekhmet/primordials/seal`: `sealer`, which puts a value in an opaque box
  only the same sealer opens, so a package keeps its intrinsics out of reach.
- `@sekhmet/primordials/subtle`: `Subtle`, which wraps a creator function
  called with `useSubtle`. It is slated for retirement
  ([#357](https://github.com/ben-laird/sekhmet/issues/357)).
- `@sekhmet/primordials/scoping`: `block` and `define`, two expression helpers.
- `@sekhmet/primordials/panic`: the `Panic` class, and `panic` and
  `panicWithoutCause`, which throw it.

You rarely need this package directly unless you build your own Sekhmet-style
types; the other packages depend on it for you.

## Install

The package is published on [JSR](https://jsr.io/@sekhmet/primordials).

```sh
deno add jsr:@sekhmet/primordials
```

For Node.js, Bun and other npm-compatible runtimes, install through JSR's npm
compatibility layer:

```sh
npx jsr add @sekhmet/primordials      # npm
pnpm dlx jsr add @sekhmet/primordials # pnpm
yarn dlx jsr add @sekhmet/primordials # yarn
bunx jsr add @sekhmet/primordials     # bun
```

The package has no root export: import `struct`, `seal`, `subtle`, `scoping`
or `panic`.

## Struct

```ts
import { assertEquals } from "@std/assert";
import { getStructParams, Struct } from "@sekhmet/primordials/struct";

class Counter extends Struct<{ count: number }> {
	increment(): number {
		return ++getStructParams(this).count;
	}
}

const counter = new Counter({ count: 0 });
counter.increment();

assertEquals(
	getStructParams(counter).count,
	1,
	"a method should update the params its Struct holds",
);
```

Copies of this package that store data the same way share one key, so each reads
the other's structs ([Concepts](./docs/concepts.md#one-key-for-every-copy) has
the limits; version 0.1.0 doesn't share it). The params are subtle API, out of
the way but not protected: any code can read and write them. For state no
other code may touch, use a `#private` field or a [sealer](#seal)
([Concepts](./docs/concepts.md#access-tiers) has the three tiers).

## Seal

A sealer is a pair of functions over a private brand of its own: `seal` puts a
value in a box, and `unseal` opens only the boxes that sealer made. A box is
frozen and has no own properties, so nothing reaches what's inside it by
reflection. A package makes its own sealer at module load and never exports
it, and puts each value's box in its slot, the registered `sealed` key, with
`sealInto`, which makes the slot impossible to write, redefine or delete
(TypeScript's `readonly` doesn't stop any of that at run time).

```ts
import { assertEquals } from "@std/assert";
import {
	sealed,
	sealer,
	sealInto,
	type Sealed,
} from "@sekhmet/primordials/seal";

const secrets = sealer<{ token: string }>();

class Account {
	declare readonly [sealed]: Sealed<{ token: string }>;

	constructor(token: string) {
		sealInto({ target: this, box: secrets.seal({ token }) });
	}
}

const account = new Account("t-1");
const box = account[sealed];

assertEquals(
	[
		secrets.unseal(box)?.token,
		sealer().unseal(box),
		Reflect.ownKeys(box),
		Reflect.set(account, sealed, secrets.seal({ token: "t-2" })),
	],
	["t-1", undefined, [], false],
	"only the box's own sealer should open it, it should show nothing, and it should stay put",
);
```

`unseal` returns `undefined` for anything its sealer didn't make: a forged
object, a Proxy of a real box, another sealer's box (another copy of the
package makes other sealers), or one built through `box.constructor`. Each
package turns that into an issue of its own.

## Subtle

`Subtle` is slated for retirement
([#357](https://github.com/ben-laird/sekhmet/issues/357)): nothing uses it, and
it hides nothing, since its key is exported. Subtle API becomes a tier: struct
params, and a package's optional `…/subtle` export.

```ts
import { assertEquals } from "@std/assert";
import { Subtle, useSubtle } from "@sekhmet/primordials/subtle";

const connect = new Subtle({ create: (url: string) => ({ url, open: true }) });

assertEquals(
	useSubtle(connect, "wss://example.test"),
	{ url: "wss://example.test", open: true },
	"useSubtle should return what the creator builds from its parameters",
);
```

## Scoping

```ts
import { assertEquals } from "@std/assert";
import { block, define } from "@sekhmet/primordials/scoping";

// block: a statement block used as an expression
const label = block(() => {
	const hour = 14;
	return hour < 12 ? "morning" : "afternoon";
});

// define: an inline value checked against a type
interface Config {
	port: number;
}
const config = define<Config>({ port: 8080 });

assertEquals(
	[label, config.port],
	["afternoon", 8080],
	"block should yield its return value, and define its argument unchanged",
);
```

## Panic

A panic means a broken invariant. Code at this level can panic; catching a
panic and hooking its report are [`@sekhmet/panic`](https://jsr.io/@sekhmet/panic)'s,
which re-exports these, so import them from there unless your package sits
below it. Two copies of this package recognize each other's panics
([Concepts](./docs/concepts.md#one-panic-across-copies)).

```ts
import { assertEquals, assertThrows } from "@std/assert";
import { Panic, panic } from "@sekhmet/primordials/panic";

const thrown = assertThrows(
	() => panic({ name: "Ledger", message: "unbalanced", cause: { off: 1 } }),
	Panic,
);

assertEquals(
	[thrown.name, thrown.message],
	["Panic (Ledger)", "unbalanced"],
	"panic should throw a Panic named and worded by its source",
);
```

## Learn more

- **Explanation:** [Concepts](./docs/concepts.md) covers the three access
  tiers, why `Struct` keeps its data behind a symbol that copies of the
  package share, how a sealer seals a package's intrinsics, why `Subtle` is
  being retired, what `block` and
  `define` are for, and why `Panic` is here.
- **Reference:** the
  [API reference on JSR](https://jsr.io/@sekhmet/primordials/doc) documents
  `Struct`, `getStructParams`, `sealer`, `Sealer`, `Sealed`, `sealed`,
  `Subtle`, `useSubtle`, `block`, `define`,
  `Panic`, `panic` and `panicWithoutCause`.

For the design and its history, see the
[decision record](https://github.com/ben-laird/sekhmet/blob/main/docs/decisions/primordials.md).

The guide is also on the
[docs site](https://ben-laird.github.io/sekhmet/primordials/).

## License

MIT. See
[LICENSE.md](https://github.com/ben-laird/sekhmet/blob/main/packages/primordials/LICENSE.md).
