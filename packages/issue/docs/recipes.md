---
kind: how-to
---

# Recipes

How-to guides for tasks that come up when you describe problems with issues.
For every export, see the [API reference](https://jsr.io/@sekhmet/issue/doc);
for why issues behave as they do, see the [concepts](./concepts.md).

## How to make an issue a panic's cause

A panic means a broken invariant. Pass an issue as its `cause`, so whoever
reads the report gets the code, the wording and the typed facts.

```ts
import { issue } from "@sekhmet/issue/issue";
import { Panic, panic } from "@sekhmet/panic";
import { assert, assertThrows } from "@std/assert";

const noRegion = issue({
	value: { region: "eu-west" },
	code: "limits/NoRegion",
	message: "No rate limit for `eu-west`.",
});

const thrown = assertThrows(
	() =>
		panic({
			message: "every region should have a rate limit",
			cause: noRegion,
		}),
	Panic,
	"every region",
	"panic should throw a Panic",
);

assert(
	thrown.cause === noRegion,
	"the panic should carry the issue as its cause",
);
```

## How to read a wrapped issue's cause

A wrapped issue's value is `{ cause }`. The cause is held as a mini `Issue`,
so view it as a main one with `Issue.fromMini` to call its methods.

```ts
import { Issue, issue } from "@sekhmet/issue/issue";
import { assertEquals } from "@std/assert";

const notFound = issue({
	value: "app.json",
	code: "config/NotFound",
	message: "No config file.",
});
const loadFailed = notFound.wrap({
	code: "config/LoadFailed",
	message: "Couldn't load the config.",
});

const cause = Issue.fromMini(loadFailed.value().cause);

assertEquals(cause.value(), "app.json", "the cause should keep its value");
```

## How to render an issue for a person

Use `render`. It prints the code and message, the hint and docs when there
are any, and each cause of a wrapped chain, once.

```ts
import { issue } from "@sekhmet/issue/issue";
import { assertEquals } from "@std/assert";

const notFound = issue({
	value: "app.json",
	code: "config/NotFound",
	message: "No config file at `app.json`.",
	hint: "Create one.",
	docs: "https://example.com/config",
});

assertEquals(
	notFound.render(),
	[
		"config/NotFound: No config file at `app.json`.",
		"  hint: Create one.",
		"  docs: https://example.com/config",
	].join("\n"),
	"render should print the heading, then the hint and docs",
);
```

## How to try several recoveries in order

Use `firstOf` with the recoveries in the order to try them. It stops at the
first success; when all fail, it fails with the last one's error. The list
can't be empty. Its residue is the widest of the list's, with no union, so
a `fail` needs no annotation.

```ts
import { fail, firstOf, succeed } from "@sekhmet/issue/recovery";
import { assertEquals } from "@std/assert";

/** The port the only succeeding recovery yields. */
const PORT = 8080;

const recovery = firstOf([fail("no backup"), fail("no remote"), succeed(PORT)]);

assertEquals(
	(await recovery.run("app.json").wait()).unwrap(),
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
import { sync } from "@sekhmet/issue/recovery";
import { assertEquals } from "@std/assert";

/** The try that first succeeds. */
const SUCCEEDS_ON = 3;

let tries = 0;
const flaky = sync((_path: string) => {
	tries += 1;
	return tries < SUCCEEDS_ON ? Err(`try ${tries} failed`) : Ok(9000);
});

const ended = await flaky.retry({ times: 4 }).run("app.json").wait();

assertEquals(ended.isOk(), true, "a retry should succeed");

assertEquals(tries, SUCCEEDS_ON, "retry should stop at the first success");
```

## How to recover only some values

Use `when` with a `test` on the value, and the error to fail with for a value
that doesn't pass. The recovery doesn't run for those.

```ts
import { type Recovery, succeed } from "@sekhmet/issue/recovery";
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
	ended.unwrapErr(),
	NOT_DEV,
	"a value that isn't a dev config should fail with otherwise",
);
```
