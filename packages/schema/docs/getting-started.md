---
kind: tutorial
---

# Getting started

In this tutorial we will validate a club member's sign-up: a name and an age
that arrive as untrusted data. We will start with a single string, grow it into
an object, read the errors it reports, tighten it with checks, and finish by
transforming what it parses. Each step is a complete program you can run.

## Install

Add the package, `@sekhmet/panic`, whose panic runtime a parse runs under
and whose `Outcome` helpers we will use to read what it returns,
`@sekhmet/vow`, whose `wait` turns a parse into a `Promise`, and
`@std/assert`, which each step uses to check its output:

```sh
deno add jsr:@sekhmet/schema jsr:@sekhmet/panic jsr:@sekhmet/vow jsr:@std/assert
```

## Parse a string

First, we build a schema that accepts a string, and parse a good value with
it:

```ts
import { assertEquals } from "@std/assert";
import { definePanicRuntime } from "@sekhmet/panic";
import { string } from "@sekhmet/schema/primitives";

const panics = definePanicRuntime();

const name = string();
const parsed = await name.parse({ input: "Ada", panics }).wait();

assertEquals(
	parsed.unwrap().unwrap(),
	"Ada",
	"a string should parse to itself",
);
```

`parse` returns a `Vow` of an `Outcome`, and `wait` gives us a `Promise` of
it. Here it is `Ok("Ada")`, and `unwrap` takes the value out: `"Ada"`. The
panic runtime, `panics`, is where a bug in your own schema code would be
caught and reported, as a `Panicked` outcome instead of an `Ok` or `Err`.

Now let's give it something that isn't a string:

```ts
import { assert, assertEquals } from "@std/assert";
import { definePanicRuntime } from "@sekhmet/panic";
import { formatIssue } from "@sekhmet/schema/issue";
import { string } from "@sekhmet/schema/primitives";

const panics = definePanicRuntime();

const name = string();
const parsed = await name.parse({ input: 42, panics }).wait();

assert(parsed.unwrap().isErr(), "a number should fail to parse as a string");

assertEquals(
	formatIssue(parsed.unwrap().unwrapErr()),
	"Expected string, received number",
	"the issue should say a string was expected and a number received",
);
```

Nothing was thrown. The `Outcome` is an `Err`, and its error is an issue that
says what went wrong; `formatIssue` turns it into the message
`Expected string, received number`.

## Describe the member

A member has a name and an age, so we put two schemas together with `object`:

```ts
import { assertEquals } from "@std/assert";
import { definePanicRuntime } from "@sekhmet/panic";
import { object } from "@sekhmet/schema/composites";
import { number, string } from "@sekhmet/schema/primitives";

const panics = definePanicRuntime();

const member = object({
	shape: { name: string(), age: number() },
});
const parsed = await member
	.parse({ input: { name: "Ada", age: 36 }, panics })
	.wait();
// {}

assertEquals(
	parsed.unwrap().unwrap(),
	{ name: "Ada", age: 36 },
	"a member with a string name and a number age should parse",
);
```

The output is `{ name: "Ada", age: 36 }`, and TypeScript knows its type:
`{ name: string; age: number }`.

## Read every problem

Let's send a sign-up with two mistakes, a number for the name and no age at
all:

```ts
import { assertEquals } from "@std/assert";
import { definePanicRuntime } from "@sekhmet/panic";
import { object } from "@sekhmet/schema/composites";
import { entries } from "@sekhmet/schema/core";
import { formatIssue } from "@sekhmet/schema/issue";
import { number, string } from "@sekhmet/schema/primitives";

const panics = definePanicRuntime();

const member = object({
	shape: { name: string(), age: number() },
});
const issues = (await member.parse({ input: { name: 1 }, panics }).wait())
	.unwrap()
	.unwrapErr();

const report = entries(issues).map(({ path, error }) => {
	return `${path.join(".")}: ${formatIssue(error)}`;
});

assertEquals(
	report,
	[
		"name: Expected string, received number",
		"age: Expected number, received undefined",
	],
	"both the wrong name and the missing age should be reported",
);
```

Notice that both problems are reported, not just the first. An object's error
is a list of issues, and `entries` gives us each one with its `path`, the keys
that lead from the object to the value that failed:

```txt
name: Expected string, received number
age: Expected number, received undefined
```

## Add checks

A name shouldn't be empty, and an age should be a whole number that isn't
negative. Each check is an option of the schema it refines:

```ts
import { assertEquals } from "@std/assert";
import { definePanicRuntime } from "@sekhmet/panic";
import { object } from "@sekhmet/schema/composites";
import { entries } from "@sekhmet/schema/core";
import { formatIssue } from "@sekhmet/schema/issue";
import { number, string } from "@sekhmet/schema/primitives";

const panics = definePanicRuntime();

const member = object({
	shape: {
		name: string({ minLength: 1 }),
		age: number({ int: true, min: 0 }),
	},
});

const good = await member
	.parse({ input: { name: "Ada", age: 36 }, panics })
	.wait();
// {}

assertEquals(
	good.unwrap().unwrap(),
	{ name: "Ada", age: 36 },
	"a sign-up that passes every check should still parse",
);

const issues = (
	await member.parse({ input: { name: "", age: 1.5 }, panics }).wait()
)
	.unwrap()
	.unwrapErr();
const report = entries(issues).map(({ path, error }) => {
	return `${path.join(".")}: ${formatIssue(error)}`;
});

assertEquals(
	report,
	[
		"name: Too small: expected string to have >= 1 characters",
		"age: Expected integer, received number",
	],
	"an empty name and a fractional age should each fail their check",
);
```

The good sign-up still parses. The bad one now reports:

```txt
name: Too small: expected string to have >= 1 characters
age: Expected integer, received number
```

## Transform the result

Finally, the club wants to know whether a member is an adult. We `map` the
parsed member to a new value; the callback runs only when parsing succeeded,
so it always receives a valid member:

```ts
import { assert, assertEquals } from "@std/assert";
import { definePanicRuntime } from "@sekhmet/panic";
import { object } from "@sekhmet/schema/composites";
import { number, string } from "@sekhmet/schema/primitives";

const panics = definePanicRuntime();

const member = object({
	shape: {
		name: string({ minLength: 1 }),
		age: number({ int: true, min: 0 }),
	},
}).map((valid) => {
	return { ...valid, adult: valid.age >= 18 };
});

const parsed = await member
	.parse({ input: { name: "Ada", age: 36 }, panics })
	.wait();
// {}

assertEquals(
	parsed.unwrap().unwrap(),
	{ name: "Ada", age: 36, adult: true },
	"a valid member should be mapped to one that says whether it is an adult",
);

const rejected = await member
	.parse({ input: { name: "Ada", age: -1 }, panics })
	.wait();
// {}

assert(
	rejected.unwrap().isErr(),
	"a negative age should be rejected before map runs",
);
```

The output is `{ name: "Ada", age: 36, adult: true }`, while an age of `-1`
is still rejected before `map` runs.

## What we built

You have built a schema that checks a sign-up, reports every problem with its
location, and turns a valid sign-up into the value your program needs, all
without a `try`/`catch`.

From here:

- [Recipes](./recipes.md) show how to handle real inputs: JSON bodies, query
  strings and forms, API responses, IDs.
- [Concepts](./concepts.md) explain why a schema parses to an `Outcome`, how
  issues work, and how schemas describe themselves.
- The [API reference on JSR](https://jsr.io/@sekhmet/schema/doc) lists every
  schema and option.
