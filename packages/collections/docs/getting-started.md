---
kind: tutorial
---

# Getting started

In this tutorial we will count the words of a sentence with a `Dict`, then
keep a sorted leaderboard in a `List`. Along the way we will read values as
`Option`s, insert or update through an `Entry`, find where a new score goes
with a binary search, and see a failed write hand its value back. Each step
is a complete program you can run.

## Install

The package is an unpublished prototype, so use it from a checkout of the
repository. The steps below also use `@sekhmet/enum`, whose `Ordering` we
compare scores with, and `@std/assert`, which each step uses to check its
output.

## Read a value

First, we make a dict and read from it. A read is an `Option`: `Some` of the
value, or `None` when the key is missing:

```ts
import { assertEquals } from "@std/assert";
import { fromEntries } from "@sekhmet/collections";

const ports = fromEntries([["http", 80]]);

assertEquals(ports.get("http").unwrapOr(0), 80);
assertEquals(ports.get("ftp").isNone(), true);
```

Notice that there is no `undefined` to check for: `isNone` says the key is
missing, and `unwrapOr` gives a fallback.

## Count words through an entry

Next, we count the words of a sentence. For each word, we take its entry:
`Occupied` if we have seen the word, `Vacant` if not. `andModify` adds one
to an `Occupied` count, and `orInsert` starts a `Vacant` one at 1:

```ts
import { assertEquals } from "@std/assert";
import { dict } from "@sekhmet/collections";

const counts = dict<string, number>();
for (const word of "the cat saw the other cat".split(" ")) {
	counts
		.entry(word)
		.andModify((n) => n + 1)
		.orInsert(1);
	// {}
}

assertEquals(
	[...counts],
	[
		["the", 2],
		["cat", 2],
		["saw", 1],
		["other", 1],
	],
);
```

The entry switched from `Vacant` to `Occupied` as it inserted, so each word
took one lookup, not a `has`, a `get` and an `insert`.

## Keep a sorted leaderboard

Now we keep the scores in a sorted list. A binary search returns
`Ok(index)` when the score is there, and `Err(insertAt)` when it isn't,
where `insertAt` is the place that keeps the list sorted:

```ts
import { assertEquals } from "@std/assert";
import { compareNumbers } from "@sekhmet/enum/ordering/mini";
import { fromArray } from "@sekhmet/collections";

const scores = fromArray([10, 20, 40]);
const search = scores.binarySearch({ target: 30, compare: compareNumbers });

assertEquals(search.isErr(), true);
assertEquals(search.unwrapErr(), 2);
```

## See a failed write hand its value back

Finally, we try to overwrite a score the board doesn't have. `set` never
grows a list, so it fails with `OutOfBounds`, and the error hands the value
back so we don't lose it:

```ts
import { assertEquals } from "@std/assert";
import { fromArray } from "@sekhmet/collections";

const scores = fromArray([10, 20]);
const written = scores.set({ index: 5, value: 99 });

assertEquals(written.isErr(), true);
assertEquals(written.unwrapErr().isOutOfBounds(), true);
assertEquals(written.unwrapErr().rejectedValue(), 99);
assertEquals(scores.toArray(), [10, 20]);
```

We have read values as `Option`s, counted words through entries, searched a
sorted list, and caught a failed write. The package README lists the rest of
each collection's surface.
