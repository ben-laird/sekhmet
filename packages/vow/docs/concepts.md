---
kind: explanation
---

# Concepts

The ideas behind `@sekhmet/vow`, and why a vow behaves the way it does. The
[recipes](./recipes.md) show how to put them to work, and the
[API reference on JSR](https://jsr.io/@sekhmet/vow/doc) documents each export.

## When to use a vow

A `Vow` is a promise-like value: it starts out `Pending` and later becomes
`Resolved` with a value, and you can derive new vows from it with `map`, `zip`
and `zipWith` before that value exists. The difference is timing. A promise
always runs its callbacks on a later microtask; a vow runs them at once.

That makes a vow the better fit where you want promise-style composition but
cannot or do not want to wait for a microtask: wiring values that arrive from
callbacks, building a dependency graph that should settle in one pass, or
testing code without `await`. Use a `Promise` for work that is asynchronous
anyway, such as I/O. `wait` turns a vow into a promise, and `@sekhmet/panic`'s
`catchUnwind` turns a promise into a vow, so each part of a program can use
whichever fits.

## Resolution is synchronous

`map` returns a new vow. If the source is already resolved, the mapping runs
immediately, inside the `map` call. Otherwise it is recorded as a dependent of
the source and runs inside the source's `resolve` call, before `resolve`
returns:

```ts
import { assertEquals } from "@std/assert";
import { vowWithResolver } from "@sekhmet/vow";

const order: string[] = [];
const { vow, resolve } = vowWithResolver<string>();

vow.map((value) => order.push(`mapped ${value}`));
order.push("before resolve");
resolve("x");
order.push("after resolve");

assertEquals(
	order,
	["before resolve", "mapped x", "after resolve"],
	"the mapping should run inside resolve, before it returns",
);
```

The same holds for `zip` and `zipWith`, which resolve inside the call that
resolves the last of their two inputs, and for chains: a value flows through
every vow that depends on it, directly or not, in one call stack. Dependents run
in the order they were attached.

This is why a vow suits a dependency graph. Once `resolve` returns, everything
downstream of it has settled, so code that runs next sees a consistent state
with nothing left in flight.

Bridging to promises is where a vow meets the microtask queue. `wait` returns
a `Promise`, and a promise never settles synchronously, so even an
already-resolved vow's promise resolves on the next microtask. A vow made from
a promise, by `@sekhmet/panic`'s `catchUnwind`, resolves from the promise's
`then` callback, so its dependents run on a microtask too, after the promise
settles.

## A vow is an enum

A `Vow` is built on `Enum` from `@sekhmet/enum`, with two variants. `Pending`
holds a `subscribe` function that registers a dependent; `Resolved` holds the
value. The dependents themselves live in a closure the constructor creates, not
in the variant. Resolving a vow swaps the first variant for the second and then
calls each dependent. There is no third state: a vow has no `Rejected` variant.

Because `Pending` holds only a way to subscribe, the value type appears only as
an output, so a vow is covariant in it, like a `Promise`: a `Vow<"a" | "b">` is
a `Vow<string>`, and a `Vow<undefined>` is a `Vow<void>`. The type is declared
`Vow<out T>`, so TypeScript checks this.

Like `Option` and `Result`, a vow comes in two forms. The mini `Vow` from
`@sekhmet/vow/mini` is the enum alone, with every operation a free function
taking the vow first, so a bundle keeps only the functions it imports. The main
`Vow` from `@sekhmet/vow` extends it with each operation as a method, so calls
chain (`vow.map(f).zip(other)`). A main vow is a mini vow too, so every mini
function accepts it, and `Vow.fromMini` views a mini vow, such as the one a
mini panic runtime's `catchUnwind` returns (`@sekhmet/panic/mini`), as a main
one over the same state.

## A vow resolves once

The first call to a vow's resolver wins. Once the vow is `Resolved`, later calls
do nothing: the value does not change and dependents are not called again.

```ts
import { assertEquals } from "@std/assert";
import { vowWithResolver } from "@sekhmet/vow";

const { vow, resolve } = vowWithResolver<number>();
const seen: number[] = [];
vow.map((n) => seen.push(n));

resolve(1);
resolve(2);

assertEquals(seen, [1], "dependents should run once, with the first value");

assertEquals(await vow.wait(), 1, "the first value should stay");
```

A vow is a value that becomes known once, not a stream of values. For a value
that changes over time, make a new vow per change or use a different tool.

## A vow cannot fail

Since a vow has no rejected state, a failure that a vow carries has to live in
its value. `@sekhmet/panic`'s `catchUnwind` does exactly that for a promise: a
promise can reject, so the vow it returns resolves with an `Outcome`,
`Ok(value)` when the promise fulfills and `Panicked(reason)` when it rejects,
since a rejection is a throw and a throw means panic. An expected failure is
classified first, as a `Result` in the value. The promise's own rejection is
always handled, so it never surfaces as an unhandled rejection. A dependent
that throws is another matter; see [errors in dependents](#errors-in-dependents).
Keeping the failure in the value means the type says the vow can carry one, and
every dependent decides what to do with it.

## Errors in dependents

A vow cannot fail, but the code that runs when it resolves can throw. If a
callback attached to a vow throws while the vow resolves, the other callbacks
still run, and the vow itself is resolved either way. Then `resolve` throws to
its caller:

- **One throw is rethrown unchanged.** It is the very value the callback
  threw, so its identity survives: a panic boundary recognizes a payload it
  has already reported.
- **Two or more are thrown as one `Panic (vow/DependentsThrew)`.** Its cause
  is an issue with the code `vow/DependentsThrew` and the value `DependentsThrewInfo` (`{ thrown }`):
  every throw, unchanged, in the order the callbacks ran. Its message counts
  them.

```ts
import { assertEquals, assertStrictEquals, assertThrows } from "@std/assert";
import { vowWithResolver } from "@sekhmet/vow";

const { vow, resolve } = vowWithResolver<number>();
const bug = new Error("bad dependent");
const seen: number[] = [];

vow.map(() => {
	throw bug;
});
vow.map((n) => seen.push(n));

assertStrictEquals(
	assertThrows(() => resolve(1), "resolve should throw the dependent's error"),
	bug,
	"the one throw should come out of resolve unchanged",
);

assertEquals(seen, [1], "the other dependent should still run");

assertEquals(await vow.wait(), 1, "the vow should resolve either way");
```

When several throw, read them from the panic's issue, by shape:

```ts
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertThrows,
} from "@std/assert";
import { readIssue } from "@sekhmet/issue/issue";
import { Panic } from "@sekhmet/primordials/panic";
import { type DependentsThrewInfo, vowWithResolver } from "@sekhmet/vow";

const { vow, resolve } = vowWithResolver<number>();
const [first, second] = [new Error("first"), new Error("second")];
vow.map(() => {
	throw first;
});
vow.map(() => {
	throw second;
});

const thrown = assertThrows(() => resolve(1), "resolve should throw");

assertInstanceOf(thrown, Panic, "several throws should come out as a Panic");

const cause = readIssue(thrown.cause);
assert(cause !== undefined, "the panic's cause should be an issue");

assertEquals(
	cause.code(),
	"vow/DependentsThrew",
	"the issue should say who threw",
);

const expected: DependentsThrewInfo = { thrown: [first, second] };

assertEquals(
	cause.value(),
	expected,
	"the issue should hold each throw, in order",
);
```

Running every dependent keeps one faulty callback from starving the rest of
the graph, and throwing at the end keeps the fault from passing silently. The
error surfaces in whoever called `resolve`, since that is the call stack the
dependents ran in.

**Derived vows follow the same rule at each level.** A vow made with `map`,
`andThen`, `zip`, `zipWith` or `all` is resolved inside a dependent of the vow
it comes from. So a single throw anywhere down a chain passes each level
unchanged and comes out of the source's `resolve` as itself. Several throws at
one level become that level's `Panic (vow/DependentsThrew)`, which then passes
up as one throw.

For a vow made from a promise, whoever resolves it is the promise's `then`
callback, not your code, so no caller could catch the error, and it would
become an unhandled promise rejection. That is why the bridge from a promise
lives in `@sekhmet/panic`: its `catchUnwind` resolves the vow inside the
boundary, so the runtime's hook reports what `resolve` throws instead. A
single throw keeps its identity, so a throw the runtime has already reported
(a dependent that unwraps a `Panicked`) isn't reported again. The same holds
when you resolve a vow yourself on someone else's stack:
`panics.catchUnwind(() => resolve(x))` reports a single throwing waiter once.
Several throws in one `resolve` are reported as vow's one panic, and a panic
its issue holds may have been reported before: report-once goes by identity
and never looks inside an issue's value, the price of keeping vow minimal and
treating no error specially. A dependent that throws is a bug,
which is what a panic means.

The one exception is a hook that itself throws. That is a panic while
panicking, so the runtime throws a `Panic (panic/HookFailure)`, which escapes the
`then` callback as an unhandled rejection and, under the Deno and Node
defaults, crashes the process, the way Rust aborts. The default hook never
throws, so this can only happen with a hook of your own that does.

A few consequences follow from where the mapping runs:

- The vow `map` returned for a throwing mapping has no value to resolve with,
  so it stays `Pending`, and so does everything derived from it. A `Vow<U>` has
  no way to hold a failure in place of a `U`.
- Mapping an already-resolved vow runs the mapping inside `map`, so a throw
  comes straight out of the `map` call. The same holds for `andThen`: a step
  that throws on an already-resolved vow throws straight out of the `andThen`
  call.
