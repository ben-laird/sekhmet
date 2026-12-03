---
kind: how-to
---

# Recipes

How-to guides for tasks that come up when you describe problems with issues.
For every export, see the [API reference](https://jsr.io/@sekhmet/issue/doc);
for why issues behave as they do, see the [concepts](./concepts.md).

## How to make an issue a panic's cause

A panic means a broken invariant. Call `raiseToPanic` on the issue that
describes it: the panic is named after the issue's code, carries the issue's
message unless you give one, and holds the issue as its `cause`, so whoever
reads the report gets the code, the wording and the typed facts.

```ts
import { issue } from "@sekhmet/issue/issue";
import { Panic } from "@sekhmet/panic";
import { assertEquals, assertStrictEquals, assertThrows } from "@std/assert";

const noRegion = issue({
	value: { region: "eu-west" },
	code: "limits/NoRegion",
	message: "No rate limit for `eu-west`.",
});

const thrown = assertThrows(
	() => {
		return noRegion.raiseToPanic({
			message: "every region should have a rate limit",
		});
	},
	Panic,
	"every region",
	"raiseToPanic should throw a Panic",
);

assertEquals(
	thrown.name,
	"Panic (limits/NoRegion)",
	"the panic should be named after the issue's code",
);

assertStrictEquals(
	thrown.cause,
	noRegion,
	"the panic should carry the issue as its cause",
);
```

Leave out `message` to use the issue's own. `panic({ name, message, cause })`
from `@sekhmet/panic` still takes an issue as a cause when the panic's name
should be something other than the code.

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

## How to tell whether a value is an issue

Use `readIssue` or `isIssue`, not `instanceof Issue`. An app can load two
copies of this package (two versions, say), and `instanceof` knows only its
own copy's issues; these recognize an issue from any copy of 0.6.0 or later
by its shape.

To use the issue, such as a caught panic's cause, read it with `readIssue`.
It reads the value once and hands back a new issue of this copy holding what
it read, or `undefined`, so a value behind getters or a Proxy can't change
its answer afterwards, and it never throws. It returns a mini `Issue`, so
view it as a main one with `Issue.fromMini` to call its methods. `isIssue`
is the yes-or-no check.

```ts
import { Issue, isIssue, issue, readIssue } from "@sekhmet/issue/issue";
import { assertEquals } from "@std/assert";

const caught: unknown = issue({
	value: "app.json",
	code: "config/NotFound",
	message: "No config file.",
});

const snapshot = readIssue(caught);
const code = snapshot && Issue.fromMini(snapshot).code();

assertEquals(code, "config/NotFound", "an issue should be recognized");

assertEquals(
	isIssue(new Error("No config file.")),
	false,
	"an error should not be an issue",
);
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
