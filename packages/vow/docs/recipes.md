---
kind: how-to
---

# Recipes

How-to guides for tasks that come up when a vow meets the rest of a program. For
every export, see the [API reference](https://jsr.io/@sekhmet/vow/doc); for why
a vow behaves as it does, see the [concepts](./concepts.md).

## How to resolve a vow later from a callback

This guide shows you how to turn a value that arrives through a callback, such
as an event, into a vow.

1. Call `vowWithResolver` to get a pending vow and the function that resolves
   it.
2. Hand `resolve` to the callback API.
3. Derive from the vow as usual; the derived vows resolve when the callback
   fires.

```ts
import { assertEquals } from "@std/assert";
import { vowWithResolver } from "@sekhmet/vow";

const target = new EventTarget();
const { vow: ready, resolve } = vowWithResolver<string>();
target.addEventListener("ready", (event) => resolve(event.type), {
	once: true,
});

const status = ready.map((type) => `got ${type}`);
target.dispatchEvent(new Event("ready"));

assertEquals(
	await status.wait(),
	"got ready",
	"the derived vow should resolve when the event fires",
);
```

A vow resolves once, so if the callback can fire more than once, only the first
call counts.

## How to resolve a vow from an executor

This guide shows you how to create a vow whose value is computed where the vow
is made, as with `new Promise`.

1. Construct a `Vow` with an executor; it receives `resolve`.
2. Compute the value and call `resolve` inside the executor. The vow is resolved
   by the time the constructor returns.

```ts
import { assertEquals } from "@std/assert";
import { Vow } from "@sekhmet/vow";

const config = new Vow<{ retries: number }>((resolve) => {
	const retries = Number("3");
	resolve({ retries });
});

const seen: number[] = [];
config.map(({ retries }) => seen.push(retries));

assertEquals(seen, [3], "the vow should be resolved when it is made");
```

## How to start a chain from a value you already have

This guide shows you how to feed a known value into code that expects a vow.

1. Wrap the value with `resolved`.
2. Pass the vow on; dependents attached to it run as soon as they are attached.

```ts
import { assertEquals } from "@std/assert";
import { resolved } from "@sekhmet/vow";

const seen: number[] = [];
resolved(2).map((n) => seen.push(n));

assertEquals(seen, [2], "a dependent should run as soon as it is attached");
```

## How to combine two vows

This guide shows you how to compute a value from two vows that may resolve in
either order.

1. Use `zipWith` with a function of both values, or `zip` for the pair itself.
2. The combined vow resolves once both inputs have resolved, inside the call
   that resolves the second one.

```ts
import { assertEquals } from "@std/assert";
import { resolved, vowWithResolver } from "@sekhmet/vow";

const { vow: quantity, resolve: setQuantity } = vowWithResolver<number>();
const total = resolved(100).zipWith(quantity, (price, qty) => price * qty);
const pair = resolved("widget").zip(quantity);

setQuantity(3);

assertEquals(await total.wait(), 300, "the total should combine both values");

assertEquals(
	await pair.wait(),
	["widget", 3],
	"zip should give both values as a pair",
);
```

## How to chain vows

This guide shows you how to run a step that needs one vow's value and itself
returns a vow, without ending up with a vow of a vow.

1. Use `andThen` with a function from the value to the next vow.
2. The chained vow resolves with the next vow's value, once both have resolved.
   When every step is already resolved, it resolves before `andThen` returns.

```ts
import { assertEquals } from "@std/assert";
import { resolved, type Vow, vowWithResolver } from "@sekhmet/vow";

const { vow: userId, resolve: setUserId } = vowWithResolver<number>();
const names = new Map<number, Vow<string>>([[7, resolved("Ada")]]);

const name = userId.andThen((id) => names.get(id) ?? resolved("unknown"));
const seen: string[] = [];
name.map((value) => seen.push(value));

setUserId(7);

assertEquals(seen, ["Ada"], "the chain should resolve inside setUserId");
```

Use `map` instead when the step returns a plain value.

## How to read a resolved vow's value synchronously

This guide shows you how to get a vow's value right now, in synchronous code,
when it may already have resolved.

1. Call `value` on the vow. It returns `Some(value)` if the vow has resolved and
   `None` if it is still pending.
2. Handle `None` there and then: `value` reads the current state and never
   waits. Use `map` or `andThen` to act on the value whenever it arrives.

```ts
import { assertEquals } from "@std/assert";
import { None, Some } from "@sekhmet/enum/option";
import { resolved, vowWithResolver } from "@sekhmet/vow";

const sync = resolved(2).andThen((n) => resolved(n * 10));

assertEquals(sync.value(), Some(20), "every step should already be resolved");

const { vow, resolve } = vowWithResolver<number>();

assertEquals(vow.value(), None(), "a pending vow should have no value yet");

resolve(1);

assertEquals(
	vow.value().unwrapOr(0),
	1,
	"a resolved vow should read its value",
);
```

To read the state as a `Poll` instead, call `poll`: it returns `Ready(value)`
or `Pending()`, and the `Poll`'s `expectReady` unwraps work you know settled
synchronously.

```ts
import { assertEquals } from "@std/assert";
import { resolved } from "@sekhmet/vow";

const sync = resolved(2).andThen((n) => resolved(n * 10));

assertEquals(
	sync.poll().expectReady("every step was resolved"),
	20,
	"a synchronous chain should be ready at once",
);
```

To branch on the state without reading the value, use the type guards
`isResolved` and `isResolvedAnd`, or `isPending`, which returns a plain
`boolean`: a pending vow can resolve at any time, so a match on one needs both
arms.

## How to await a vow in async code

This guide shows you how to hand a vow's value to code that works with promises.

1. Call `wait` on the vow to get a `Promise` of its value.
2. `await` it, or pass it to anything that takes a promise.

```ts
import { assertEquals } from "@std/assert";
import { vowWithResolver } from "@sekhmet/vow";

const { vow, resolve } = vowWithResolver<string>();
const pending = vow.wait();

resolve("hello");

assertEquals(await pending, "hello", "the promise should give the value");
```

The promise resolves on a later microtask, even when the vow is already
resolved.

## How to turn a promise into a vow and handle failure

This guide shows you how to bring a promise's outcome into a vow graph without
losing its rejection. The bridge is `@sekhmet/panic`'s `catchUnwind`, since a
rejection is a throw, and a throw means panic.

1. Run the promise through your program's panic runtime:
   `panics.catchUnwind(() => promise)`. The vow it returns stays pending until
   the promise settles, then resolves with an `Outcome`.
2. When a rejection is an expected failure, classify it first, as a `Result`
   (`promise.then(Ok, Err)`): the boundary settles `Ok` with that `Result`.
   Any other rejection is `Panicked`, reported to the hook.
3. `map` the vow (the root runtime's `catchUnwind` returns a main `Vow`) and
   `match` on the `Outcome`, then on the `Result` inside its `Ok`, to handle
   each case.

```ts
import { assertEquals } from "@std/assert";
import { match } from "@sekhmet/enum/core/mini";
import { Err, Ok } from "@sekhmet/enum/result";
import { definePanicRuntime } from "@sekhmet/panic";

const panics = definePanicRuntime(); // once, at your program's entry point
const request: Promise<number> = Promise.reject(new Error("offline"));
const loaded = panics.catchUnwind(() => {
	return request.then(Ok<number, unknown>, Err<number, unknown>);
});
const message = loaded.map((caught) => {
	return match(caught)({
		Ok: (result) => {
			return match(result)({
				Ok: (value) => `loaded ${String(value)}`,
				Err: (reason) => {
					if (reason instanceof Error) {
						return `failed: ${reason.message}`;
					}
					return `failed: ${String(reason)}`;
				},
			});
		},
		Panicked: () => "bug",
	});
});

assertEquals(
	await message.wait(),
	"failed: offline",
	"an expected rejection should reach the vow as an Err inside Ok",
);
```

The reason is typed `unknown`, since a promise can reject with anything, so
narrow it before use. The panic runtime also catches a different failure: a
dependent of the vow that throws, which is a bug, not an outcome of the
promise. See
[how to catch errors thrown by dependents](#how-to-catch-errors-thrown-by-dependents).

## How to catch errors thrown by dependents

This guide shows you how to resolve a vow when a dependent's callback might
throw.

1. Call `resolve` inside a `try`, or wherever your program reports faults.
2. Catch what it throws: the one dependent's throw itself, or, when several
   threw, a `Panic (vow/DependentsThrew)` whose cause is an issue with the
   value `DependentsThrewInfo` (`{ thrown }`), each throw in order. Read it by shape with
   `readIssue` from `@sekhmet/issue/issue`, then its `code()` and `value()`.

```ts
import { assertEquals } from "@std/assert";
import { vowWithResolver } from "@sekhmet/vow";

const { vow, resolve } = vowWithResolver<number>();
const bug = new Error("bad dependent");
vow.map(() => {
	throw bug;
});

let caught: unknown;
try {
	resolve(1);
} catch (error: unknown) {
	caught = error;
}

assertEquals(caught, bug, "resolve should throw the dependent's error");
```

The vow is resolved and every other dependent has run by the time the error
reaches you. See [errors in dependents](./concepts.md#errors-in-dependents) for
why.

If you run inside a panic runtime, resolve inside its boundary instead:
`panics.catchUnwind(() => resolve(1))` reports what `resolve` throws through
the runtime's hook. A single throw keeps its identity, so one the runtime has
already reported isn't reported again.

A vow made from a promise is different: you never call its resolver, the
promise's `then` callback does, so there is no `try` to put it in. Its
dependents' errors go to the panic runtime whose `catchUnwind` made it.

1. Make the vow with `catchUnwind` on the panic runtime your program runs in.
2. Set that runtime's hook to report faults; it receives what each
   resolution's dependents threw.

```ts
import { assertEquals, assertInstanceOf } from "@std/assert";
import { definePanicRuntime } from "@sekhmet/panic";
import { Ok } from "@sekhmet/panic/outcome";

const panics = definePanicRuntime();
const reported: unknown[] = [];
panics.setHook(({ payload }) => reported.push(payload)); // stands in for a real reporter

// The root runtime's catchUnwind settles a main Vow of a main Outcome
const loaded = panics.catchUnwind(() => Promise.resolve(1));
loaded.map(() => {
	throw new Error("bad dependent");
});

assertEquals(
	await loaded.wait(),
	Ok(1),
	"the vow should resolve with the promise's value",
);

assertEquals(
	reported.length,
	1,
	"the dependent's throw should be reported once",
);

assertInstanceOf(
	reported[0],
	Error,
	"the hook should receive the dependent's error",
);
```
