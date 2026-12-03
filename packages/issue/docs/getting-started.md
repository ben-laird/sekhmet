---
kind: tutorial
---

# Getting started

In this tutorial we will describe what goes wrong in a small config loader.
We will describe a missing config file as an issue, wrap it in a load failure,
render the chain for a person, and hand the issue back in an `Err`. Each step
is a complete program you can run.

## 1. Describe the problem as an issue

An issue is one occurrence of something going wrong. It has a permanent
`code`, a `message`, and optionally a `hint` and a `docs` link. It also holds
a **value**: the typed facts about the problem. Here the value is the path we
looked for.

```ts
import { issue } from "@sekhmet/issue/issue";
import { assertEquals } from "@std/assert";

/** The config file we looked for. */
const PATH = "app.json";

/** The permanent code of a missing config file. */
const NOT_FOUND = "config/NotFound";

const notFound = issue({
	value: { path: PATH },
	code: NOT_FOUND,
	message: "No config file at `app.json`.",
	hint: "Create one, or run with the default config.",
});

assertEquals(
	notFound.value(),
	{ path: PATH },
	"the issue should hold its value",
);

assertEquals(notFound.code(), NOT_FOUND, "the issue should keep its code");
```

The words are for people, and the value is for code. Neither ever changes.

## 2. Wrap the cause, and render it

A missing file is the cause of a bigger problem: the config couldn't be
loaded. `wrap` makes a new issue whose value holds the first one as its
`cause`. `render` prints the issue and its chain of causes for a person.

```ts
import { issue } from "@sekhmet/issue/issue";
import { assertEquals, assertStrictEquals } from "@std/assert";

const notFound = issue({
	value: { path: "app.json" },
	code: "config/NotFound",
	message: "No config file at `app.json`.",
	hint: "Create one, or run with the default config.",
});

const loadFailed = notFound.wrap({
	code: "config/LoadFailed",
	message: "Couldn't load the config for `api`.",
	docs: "https://example.com/config",
});

assertStrictEquals(
	loadFailed.value().cause,
	notFound,
	"the load failure should hold the missing file as its cause",
);

assertEquals(
	loadFailed.render(),
	[
		"config/LoadFailed: Couldn't load the config for `api`.",
		"  docs: https://example.com/config",
		"caused by config/NotFound: No config file at `app.json`.",
		"  hint: Create one, or run with the default config.",
	].join("\n"),
	"the rendered load failure should print its cause after it",
);
```

## 3. Hand the issue back in an `Err`

A loader that can fail returns a `Result` whose error is the issue. Its
caller decides what to do about it: here, use a default port.

```ts
import { Err, Ok, type Result } from "@sekhmet/enum/result";
import { type Issue, issue } from "@sekhmet/issue/issue";
import { assertEquals } from "@std/assert";

interface Path {
	readonly path: string;
}

/** The port to use when there is no config file. */
const DEFAULT_PORT = 8080;

function readPort(path: string): Result<number, Issue<Path>> {
	if (path === "app.json") return Ok(80);

	return Err(
		issue({
			value: { path },
			code: "config/NotFound",
			message: `No config file at \`${path}\`.`,
		}),
	);
}

const port = readPort("dev.json").unwrapOr(DEFAULT_PORT);

assertEquals(
	port,
	DEFAULT_PORT,
	"a missing config should fall back to the default",
);
```

## What we built

We described a problem as an issue with typed facts, wrapped it as the cause
of a bigger one, rendered the chain, and handed it to a caller in an `Err`.
Next:

- the [recipes](./recipes.md) show how to make an issue a panic's cause and
  read a wrapped issue's cause;
- the [concepts](./concepts.md) explain why an issue never changes and why a
  cause lives in its value.
