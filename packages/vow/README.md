# @sekhmet/vow

`Vow` is a promise-like value that resolves **synchronously**. A vow is
`Pending` until something resolves it, then `Resolved` with its value. Callbacks
attached with `map`, `andThen` or `zip` run inside the `resolve` call, not on a
later microtask, so a value flows through a chain of vows in one call stack.
`wait` bridges a vow to a promise; `@sekhmet/panic`'s `catchUnwind` turns a
promise into a vow.

## Install

The package is published on [JSR](https://jsr.io/@sekhmet/vow).

```sh
deno add jsr:@sekhmet/vow
```

For Node.js, Bun and other npm-compatible runtimes, install through JSR's npm
compatibility layer:

```sh
npx jsr add @sekhmet/vow      # npm
pnpm dlx jsr add @sekhmet/vow # pnpm
yarn dlx jsr add @sekhmet/vow # yarn
bunx jsr add @sekhmet/vow     # bun
```

## Example

```ts
import { assertEquals } from "@std/assert";
import { vowWithResolver } from "@sekhmet/vow";

const { vow: price, resolve: setPrice } = vowWithResolver<number>();
const { vow: quantity, resolve: setQuantity } = vowWithResolver<number>();

const seen: number[] = [];
const total = price.zipWith(quantity, (p, q) => p * q);
total.map((value) => seen.push(value));

setPrice(5);

assertEquals(seen, [], "the total should still wait for the quantity");

setQuantity(3);

assertEquals(seen, [15], "the total should run inside setQuantity");

assertEquals(await total.wait(), 15, "the promise should give the same total");
```

## API

`@sekhmet/vow` is the method-chaining API: every operation on a vow is a
method, and every method or constructor that returns a vow returns this main
`Vow`. `value` and `poll` return `@sekhmet/enum`'s main `Option` and `Poll`.
`@sekhmet/vow/mini` has the same operations as tree-shakable free functions
taking the vow first (`map(vow, f)`), for when bundle size matters. A main
`Vow` extends the mini one, so every mini function accepts it, and
`Vow.fromMini(vow)` views a mini vow as a main one.

| Export                                    | Does                                                         |
| ----------------------------------------- | ------------------------------------------------------------ |
| `new Vow(executor)`                       | a vow the executor resolves, now or later                    |
| `vowWithResolver()`                       | a pending vow and the function that resolves it              |
| `resolved(value)`                         | a vow already resolved with `value`                          |
| `all(vows)`                               | a vow of every value, in order, once all resolve             |
| `Vow.fromMini(vow)`                       | a main view of a mini vow, sharing its state                 |
| `vow.map(f)`                              | a vow of `f(value)`                                          |
| `vow.andThen(f)`                          | a vow of the value of the vow `f(value)` returns             |
| `vow.zip(other)`, `vow.zipWith(other, f)` | a vow of both values once both resolve                       |
| `vow.wait()`                              | a `Promise` of the value                                     |
| `vow.value()`                             | `Some(value)` once resolved, `None` while pending, read now  |
| `vow.poll()`                              | `Ready(value)` once resolved, `Pending()` while pending, now |
| `vow.isResolved()`                        | a type guard: whether the vow has resolved                   |
| `vow.isPending()`                         | a `boolean`: whether the vow is still pending                |
| `vow.isResolvedAnd(f)`                    | a type guard: whether its resolved value passes `f`          |

## Learn more

- **Tutorial:** [Getting started](./docs/getting-started.md) builds an order
  total from values that arrive separately, step by step.
- **How-to guides:** [Recipes](./docs/recipes.md) for resolving a vow from a
  callback or an executor, starting a chain from a value you already have,
  combining vows, chaining a step that returns a vow, reading a resolved vow's
  value synchronously, awaiting a vow, turning a promise into a vow and handling
  its failure, and catching errors thrown by dependents.
- **Explanation:** [Concepts](./docs/concepts.md) covers when to use a vow
  rather than a promise, why resolution is synchronous, how a vow is built as an
  enum, resolve-once semantics, why a vow cannot fail, and errors in dependents.
- **Reference:** the [API reference on JSR](https://jsr.io/@sekhmet/vow/doc)
  documents every export.

The guides are also on the
[docs site](https://ben-laird.github.io/sekhmet/vow/).

## Design record

The
[decision record](https://github.com/ben-laird/sekhmet/blob/main/docs/decisions/vow.md)
keeps the history of the package's design decisions and the alternatives they
replaced.

## License

MIT. See
[LICENSE.md](https://github.com/ben-laird/sekhmet/blob/main/packages/vow/LICENSE.md).
