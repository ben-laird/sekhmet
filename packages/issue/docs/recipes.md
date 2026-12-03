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
