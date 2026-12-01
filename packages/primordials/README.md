# @sekhmet/primordials

The small building blocks the other Sekhmet packages are made of:

- `@sekhmet/primordials/struct`: `Struct`, a base class that keeps its data
  behind a symbol, and `getStructParams` to read it.
- `@sekhmet/primordials/subtle`: `Subtle`, which hides a creator function behind
  `useSubtle`.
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

The package has no root export: import `struct`, `subtle`, `scoping` or
`panic`.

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
the limits; version 0.1.0 doesn't share it). The data is out of the way, not
protected: any code can reach it.

## Subtle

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

- **Explanation:** [Concepts](./docs/concepts.md) covers why `Struct` keeps its
  data behind a symbol that copies of the package share, why `Subtle` hides a
  creator, what `block` and
  `define` are for, and why `Panic` is here.
- **Reference:** the
  [API reference on JSR](https://jsr.io/@sekhmet/primordials/doc) documents
  `Struct`, `getStructParams`, `Subtle`, `useSubtle`, `block`, `define`,
  `Panic`, `panic` and `panicWithoutCause`.

For the design and its history, see the
[decision record](https://github.com/ben-laird/sekhmet/blob/main/docs/decisions/primordials.md).

The guide is also on the
[docs site](https://ben-laird.github.io/sekhmet/primordials/).

## License

MIT. See
[LICENSE.md](https://github.com/ben-laird/sekhmet/blob/main/packages/primordials/LICENSE.md).
