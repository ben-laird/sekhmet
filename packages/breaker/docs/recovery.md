---
kind: how-to
---

# Recoveries

How-to guides for building the recoveries a breaker guards. A
`Recovery<T, R, E>` is a typed repair, sync or async: a `Struct` wrapping
`(value: T) => Vow<Outcome<Result<R, E>>>`, which settles `Ok` with a
`Result` (`Ok` with a residue, or `Err` with an error) when the repair
returns, or `Panicked` with the payload of a bug. It
lives in breaker, its only package user, until `@sekhmet/effect`'s `Effect`
covers it (see the
[decision record](https://github.com/ben-laird/sekhmet/blob/main/docs/decisions/breaker.md)).
Import it from `@sekhmet/breaker/recovery` for method chaining, or
`@sekhmet/breaker/recovery/mini` for free functions.

A recovery built with `sync`, `succeed` or `fail` settles before `run`
returns; `fromPromise` builds an async one under a panic boundary, carries a
rejection as an `Err` inside `Ok`, and settles a `Panic` rejection as
`Panicked`, which every combinator passes through without trying anything
else.

## How to try several recoveries in order

Use `firstOf` with the recoveries in the order to try them. It stops at the
first success; when all fail, it fails with the last one's error. The list
can't be empty. Its residue is the widest of the list's, with no union, so
a `fail` needs no annotation. `or` and `orElse` join two the same way;
`orElse` builds the next from the error.

```ts
import { fail, firstOf, succeed } from "@sekhmet/breaker/recovery";
import { assertEquals } from "@std/assert";

/** The port the only succeeding recovery yields. */
const PORT = 8080;

const recovery = firstOf([fail("no backup"), fail("no remote"), succeed(PORT)]);

assertEquals(
	(await recovery.run("app.json").wait()).unwrap().unwrap(),
	PORT,
	"the first success should be the outcome",
);
```

## How to retry a flaky recovery

Use `retry` with how many more times to run it after a failure. Each run
starts once the previous one has settled; when they all fail, the last error
is kept.

```ts
import { Err, Ok } from "@sekhmet/enum/result";
import { sync } from "@sekhmet/breaker/recovery";
import { assertEquals } from "@std/assert";

/** The try that first succeeds. */
const SUCCEEDS_ON = 3;

let tries = 0;
const flaky = sync((_path: string) => {
	tries += 1;
	return tries < SUCCEEDS_ON ? Err(`try ${tries} failed`) : Ok(9000);
});

const ended = await flaky.retry({ times: 4 }).run("app.json").wait();

assertEquals(ended.unwrap().isOk(), true, "a retry should succeed");

assertEquals(tries, SUCCEEDS_ON, "retry should stop at the first success");
```

## How to recover only some values

Use `when` with a `test` on the value, and the error to fail with for a value
that doesn't pass. The recovery doesn't run for those.

```ts
import { type Recovery, succeed } from "@sekhmet/breaker/recovery";
import { assertEquals } from "@std/assert";

/** The error a value that isn't a dev config fails with. */
const NOT_DEV = "only dev configs have a default";

const useDevPort: Recovery<string, number, never> = succeed(3000);
const devOnly = useDevPort.when({
	test: (path) => path.startsWith("dev"),
	otherwise: NOT_DEV,
});

const ended = await devOnly.run("app.json").wait();

assertEquals(
	ended.unwrap().unwrapErr(),
	NOT_DEV,
	"a value that isn't a dev config should fail with otherwise",
);
```

## How to recover from an issue

A recovery knows nothing about `@sekhmet/issue`. Run it on the issue's value,
and keep the outcome where the result belongs.

```ts
import { fail, succeed } from "@sekhmet/breaker/recovery";
import { issue } from "@sekhmet/issue/issue";
import { assertEquals } from "@std/assert";

/** The port to use when there is no config file. */
const DEFAULT_PORT = 8080;

const notFound = issue({
	value: "app.json",
	code: "config/NotFound",
	message: "No config file.",
});
const useDefault = fail("`app.bak` can't be read.").or(succeed(DEFAULT_PORT));

const ended = await useDefault.run(notFound.value()).wait();

assertEquals(
	ended.unwrap().unwrap(),
	DEFAULT_PORT,
	"the default should recover",
);
```
