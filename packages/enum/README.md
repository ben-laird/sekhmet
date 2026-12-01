# @sekhmet/enum

Rust-style enums for TypeScript: an `Enum` base class whose variants are tuples,
plus the types built on it: `Option`, `Result`, `Either`, `FailureMode`,
`Ordering`, `Latch`, `Poll` and `ControlFlow`, and `OptionSlot` and
`LatchSlot`, places that hold an `Option` or a `Latch` and can change which one.

Each value is a class instance holding one variant, `[kind]` or `[kind, value]`.
You narrow it with type guards (`isolate`, `isSome`, `isOk`) or handle every
variant with `match`, which TypeScript checks for exhaustiveness.

## Install

The package is published on [JSR](https://jsr.io/@sekhmet/enum).

```sh
deno add jsr:@sekhmet/enum
```

For Node.js, Bun and other npm-compatible runtimes, install through JSR's npm
compatibility layer:

```sh
npx jsr add @sekhmet/enum      # npm
pnpm dlx jsr add @sekhmet/enum # pnpm
yarn dlx jsr add @sekhmet/enum # yarn
bunx jsr add @sekhmet/enum     # bun
```

The package has no root export: import the feature you need.

| Entrypoint                   | What it holds                                       |
| ---------------------------- | --------------------------------------------------- |
| `@sekhmet/enum/core`         | `Enum`, `Split`, `Isolate`, `Eliminate`             |
| `@sekhmet/enum/option`       | `Option`: `Some(value)` or `None()`                 |
| `@sekhmet/enum/option-slot`  | `OptionSlot`: holds an `Option` you can replace     |
| `@sekhmet/enum/result`       | `Result`: `Ok(value)` or `Err(error)`               |
| `@sekhmet/enum/either`       | `Either`: `Left(value)` or `Right(value)`           |
| `@sekhmet/enum/failure-mode` | `FailureMode`: `FailedOpen(o)` or `FailedClosed(c)` |
| `@sekhmet/enum/ordering`     | `Ordering`: `Less()`, `Equal()`, `Greater()`        |
| `@sekhmet/enum/latch`        | `Latch`: `Active(a)` or `Inactive(i)`               |
| `@sekhmet/enum/latch-slot`   | `LatchSlot`: holds a `Latch` you can switch         |
| `@sekhmet/enum/poll`         | `Poll`: `Ready(value)` or `Pending()`               |
| `@sekhmet/enum/control-flow` | `ControlFlow`: `Continue(value)` or `Break(value)`  |
| `@sekhmet/enum/decided`      | `Decided`: the types main's signatures settle on    |

## Main and mini

Every feature comes in two styles with the same behaviour:

- **Main** (`@sekhmet/enum/option`): classes with methods, so calls chain.
- **Mini** (`@sekhmet/enum/option/mini`): free functions that take the value
  first, so a bundler keeps only the functions you import.

```ts
import { assertEquals } from "@std/assert";
import { Some } from "@sekhmet/enum/option";
import * as mini from "@sekhmet/enum/option/mini";

// Main: methods
const chained = Some(21)
	.map((n) => n * 2)
	.filter((n) => n > 40)
	.unwrapOr(0);

// Mini: functions
const composed = mini.unwrapOr(
	mini.filter(
		mini.map(mini.Some(21), (n) => n * 2),
		(n) => n > 40,
	),
	0,
);

assertEquals(chained, 42, "the main chain should double 21 and keep it");

assertEquals(composed, 42, "the mini calls should give the same 42");
```

A main value is also a mini value, so mini functions accept it. A main method
that returns another feature's type returns that feature's main class:
`Some(1).okOr("missing")` is a main `Result`.

## Option

```ts
import { assertEquals } from "@std/assert";
import { None, type Option, Some } from "@sekhmet/enum/option";

function findUser(id: number): Option<{ name: string }> {
	return id === 1 ? Some({ name: "Ada" }) : None();
}

assertEquals(
	findUser(1)
		.map((user) => user.name)
		.unwrapOr("anonymous"),
	"Ada",
	"a found user should give their name",
);

assertEquals(
	findUser(2)
		.map((user) => user.name)
		.unwrapOr("anonymous"),
	"anonymous",
	"a missing user should fall back to anonymous",
);
```

## Result

```ts
import { assertEquals } from "@std/assert";
import { Err, Ok, type Result } from "@sekhmet/enum/result";

function parsePort(text: string): Result<number, string> {
	const port = Number(text);
	return Number.isInteger(port) && port > 0
		? Ok(port)
		: Err(`invalid port: ${text}`);
}

assertEquals(
	parsePort("8080").unwrapOr(80),
	8080,
	"a numeric port should parse",
);

assertEquals(
	parsePort("http")
		.mapErr((e) => e.toUpperCase())
		.unwrapErr(),
	"INVALID PORT: HTTP",
	"a non-numeric port should be an error",
);
```

## Either

An `Either` holds a value of one of two types, where neither side is the
error. Unlike a plain `L | R`, it keeps track of which side the value came
from. `intoInner()` gives the plain union back.

```ts
import { assertEquals } from "@std/assert";
import { type Either, Left, Right } from "@sekhmet/enum/either";

function lookup(key: string): Either<number, string> {
	return key === "port" ? Left(8080) : Right(`unknown key: ${key}`);
}

assertEquals(
	lookup("port").either({
		onLeft: (port) => `port ${port}`,
		onRight: (message) => message,
	}),
	"port 8080",
	"a known key should come from the left",
);

assertEquals(
	lookup("host").flip().leftOr("none"),
	"unknown key: host",
	"flipping should move an unknown key's message to the left",
);
```

## FailureMode

A `FailureMode` is the decision a guard makes when it fails: `FailedOpen(o)`
lets the request through, `FailedClosed(c)` blocks it. It records which mode
a guard failed into, not what caused the failure (the FMEA sense of "failure
mode" is different). It is shaped like `Either`, with its own variants:
`failedOpen()` and `failedClosed()` read a side as an `Option`, and
`toEither`/`fromEither` convert, `FailedOpen` on the left.

Failing **open** lets the call through (the security sense); an **open**
circuit breaker blocks calls (the electrical sense).

```ts
import { assertEquals } from "@std/assert";
import {
	type FailureMode,
	FailedClosed,
	FailedOpen,
} from "@sekhmet/enum/failure-mode";

function onAuthOutage(route: string): FailureMode<string, number> {
	return route.startsWith("/public") ? FailedOpen(route) : FailedClosed(503);
}

assertEquals(
	onAuthOutage("/admin").failedClosedOr(200),
	503,
	"a private route should fail closed with a 503",
);

assertEquals(
	onAuthOutage("/public/logo.png").isFailedOpen(),
	true,
	"a public route should fail open",
);
```

## ControlFlow

A `ControlFlow` tells the caller whether to go on or exit early, like Rust's
`std::ops::ControlFlow`: a middleware layer, a visitor or a loop step returns
`Continue(value)` to go deeper or `Break(value)` to turn back.

```ts
import { assertEquals } from "@std/assert";
import { Break, Continue, type ControlFlow } from "@sekhmet/enum/control-flow";

function guard(token: string): ControlFlow<string, { user: string }> {
	if (token === "") return Break("401 Unauthorized");
	return Continue({ user: token });
}

assertEquals(
	guard("ada")
		.continueValue()
		.map((ctx) => ctx.user)
		.unwrap(),
	"ada",
	"a token should continue with its user",
);

assertEquals(
	guard("").breakValue().unwrap(),
	"401 Unauthorized",
	"an empty token should break with a 401",
);
```

## Ordering

```ts
import { assertEquals } from "@std/assert";
import { compareNumbers, compareStrings } from "@sekhmet/enum/ordering";

const people = [
	{ name: "Bea", age: 30 },
	{ name: "Al", age: 30 },
];

people.sort((a, b) =>
	compareNumbers(a.age, b.age)
		.andThen(compareStrings(a.name, b.name))
		.toNumber(),
);

assertEquals(
	people.map((p) => p.name),
	["Al", "Bea"],
	"people of the same age should sort by name",
);
```

## OptionSlot

An `Option` never changes. An `OptionSlot` is a place that holds one and can
change which: `state()` hands out the option it holds now, and `insert`,
`getOrInsert`, `getOrInsertWith`, `replace`, `take` and `takeIf` make it hold
another.

```ts
import { assertEquals } from "@std/assert";
import { None, Some } from "@sekhmet/enum/option";
import { optionSlot } from "@sekhmet/enum/option-slot";

const cache = optionSlot<number>(None());
const before = cache.state();

cache.getOrInsertWith(() => 42);

assertEquals(cache.state(), Some(42), "the slot should hold the new value");

assertEquals(before, None(), "the earlier snapshot should not change");
```

## Latch

A `Latch` is a two-state value: where something that switches stands now.

```ts
import { assertEquals } from "@std/assert";
import { Inactive, type Latch } from "@sekhmet/enum/latch";

const connection: Latch<string, string> = Inactive("closed by peer");

assertEquals(
	connection.mapOrElse(
		(socket) => `open on ${socket}`,
		(reason) => `closed: ${reason}`,
	),
	"closed: closed by peer",
	"an inactive latch should take the second mapping",
);
```

## LatchSlot

A `LatchSlot` holds a `Latch` and switches it: the `activate…` and
`deactivate…` methods make it hold another, and `state()` hands out the latch
it holds now.

```ts
import { assertEquals } from "@std/assert";
import { Active, Inactive } from "@sekhmet/enum/latch";
import { latchSlot } from "@sekhmet/enum/latch-slot";

const connection = latchSlot<string, string>(Active("socket"));
connection.deactivate("closed by peer");

assertEquals(
	connection.state(),
	Inactive("closed by peer"),
	"deactivating should switch the slot",
);
```

## Poll

```ts
import { assertEquals } from "@std/assert";
import { Pending, Ready } from "@sekhmet/enum/poll";

assertEquals(
	Ready(1)
		.map((n) => n + 1)
		.isReady(),
	true,
	"mapping a ready poll should keep it ready",
);

assertEquals(
	Pending<number>().isPending(),
	true,
	"a pending poll should be pending",
);
```

Like Rust's, some methods exist only for one shape of receiver: a `this`
parameter makes `flatten` a method of an `Option<Option<T>>` or a
`Result<Result<T, E>, E>` alone, `transpose` of an `Option<Result<T, E>>` or
a `Result<Option<T>, E>`, `unzip` of an `Option<[T, U]>`,
`mapOk`/`mapErr` of a `Poll<Result<T, E>>`, and `intoValue` of a
`ControlFlow<T, T>`. `Either` has `map` for an `Either<T, T>`, and
`factorNone`, `factorErr`, `factorOk`, `factorFirst` and `factorSecond` for an
`Either` whose sides are `Option`s, `Result`s or pairs.
Calling one on any other receiver is a type error.

```ts
import { assertEquals } from "@std/assert";
import { Ok, type Result } from "@sekhmet/enum/result";
import { type Poll, Ready } from "@sekhmet/enum/poll";

const done: Poll<Result<number, string>> = Ready(Ok(1));

assertEquals(
	done.mapOk((n) => n + 1).map((result) => result.unwrap()),
	Ready(2),
	"mapOk should reach the Ok inside a ready poll",
);
```

## Your own enums

```ts
import { assertEquals } from "@std/assert";
import { Enum, type Split } from "@sekhmet/enum/core";

type Shape = Split<{ Circle: [radius: number]; Square: [side: number] }>;

const square = new Enum<Shape>("Square", 3);
const area = square.match({
	Circle: (radius) => Math.PI * radius ** 2,
	Square: (side) => side ** 2,
});

assertEquals(area, 9, "a square of side 3 should have area 9");
```

## Learn more

- Guides: [getting started](docs/getting-started.md),
  [concepts](docs/concepts.md) and [recipes](docs/recipes.md), also on the
  [docs site](https://ben-laird.github.io/sekhmet/enum/).
- API reference: [jsr.io/@sekhmet/enum](https://jsr.io/@sekhmet/enum).

## Design record

The
[decision record](https://github.com/ben-laird/sekhmet/blob/main/docs/decisions/enum.md)
keeps the history of the package's design decisions and the alternatives they
replaced.

## License

MIT. See
[LICENSE.md](https://github.com/ben-laird/sekhmet/blob/main/packages/enum/LICENSE.md).
