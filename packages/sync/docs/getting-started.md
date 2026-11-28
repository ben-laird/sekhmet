---
kind: tutorial
---

# Getting started

In this tutorial we will limit how much work runs at once, then pool
database connections. We will start with a semaphore of two permits, let a
caller give up on a wait, and finish with a pool that reuses its
connections and closes them on shutdown. Each step is a complete program
you can run.

## Install

`@sekhmet/sync` is an unpublished prototype, so it is used from a checkout
of the repository. Besides it, each step uses `@sekhmet/panic`, whose
runtime is the boundary waiters wake in, `@sekhmet/vow`, which `acquire`
and `checkout` return, `@sekhmet/lifetime` and `@sekhmet/dispatch`, and
`@std/assert`, which each step uses to check its output.

## Limit work with a semaphore

A semaphore holds a number of permits. Acquiring one returns a vow of an
`Acquisition`; a permit is a `Lifetime`, so `using` gives it back when the
block exits. Here three tasks share two permits, so the third waits until
one of the first two is done:

```ts
import { definePanicRuntime } from "@sekhmet/panic";
import { Semaphore } from "@sekhmet/sync";
import { wait } from "@sekhmet/vow/mini";
import { assertEquals } from "@std/assert";

const semaphore = new Semaphore({
	permits: 2,
	panics: definePanicRuntime(),
	disposeCause: "done",
});
let running = 0;
let peak = 0;

async function task(): Promise<void> {
	using _permit = (await wait(semaphore.acquire())).unwrapAcquired();
	running += 1;
	peak = Math.max(peak, running);
	await Promise.resolve();
	running -= 1;
}

await Promise.all([task(), task(), task()]);
assertEquals(peak, 2);
assertEquals(semaphore.available(), 2);
```

Waiters are served in the order they arrived, and `tryAcquire` never takes
a permit while anyone waits, so no task is overtaken.

## Give up on a wait

A wait can be cancelled through a `DispatchSignal`, such as a timeout your
scheduler dispatches. The waiter leaves the queue and its vow settles
`Cancelled` with the signal's value, instead of hanging:

```ts
import { DispatchController } from "@sekhmet/dispatch";
import { definePanicRuntime } from "@sekhmet/panic";
import { Semaphore } from "@sekhmet/sync";
import { wait } from "@sekhmet/vow/mini";
import { assertEquals } from "@std/assert";

const panics = definePanicRuntime();
const semaphore = new Semaphore({ permits: 1, panics, disposeCause: "done" });
using _busy = semaphore.tryAcquire().unwrap();

const timeout = new DispatchController<string>({ panics });
const waiting = semaphore.acquire({ signal: timeout.signal });
timeout.dispatch("gave up after 5s");

const acquisition = await wait(waiting);
assertEquals(acquisition.cancelled().unwrap(), "gave up after 5s");
assertEquals(semaphore.waiting(), 0);
```

## Pool connections

A `Pool` lends out the values of a lifetime `Resource`. It starts one only
when a checkout finds none idle, up to `max`, and reuses returned ones. A
checkout settles with a guard `Lifetime` holding the connection; ending it
returns the connection to the pool:

```ts
import { Resource } from "@sekhmet/lifetime";
import { definePanicRuntime } from "@sekhmet/panic";
import { Pool } from "@sekhmet/sync";
import { wait } from "@sekhmet/vow/mini";
import { assertEquals } from "@std/assert";

let opened = 0;
const database = new Resource<string, { readonly id: number }, string>({
	init: async () => {
		await Promise.resolve();
		opened += 1;
		return { id: opened };
	},
	deinit: () => {},
});
const pool = new Pool({
	resource: database,
	input: "postgres://localhost",
	max: 2,
	panics: definePanicRuntime(),
	disposeCause: "returned",
});

async function query(): Promise<void> {
	using _connection = (await wait(pool.checkout())).expectCheckedOut(
		"the pool is open",
	);
	await Promise.resolve();
}

await Promise.all([query(), query(), query(), query()]);
assertEquals(opened, 2);
assertEquals(pool.idle(), 2);
```

If starting a connection panics, the panic is reported once through the
pool's runtime, the checkout settles `Panicked`, and its place in the pool
is given back, so the next checkout can try again.

## Shut the pool down

The pool has a lifetime of its own, which owns every connection it
started. Ending it refuses waiting and new checkouts with `Refused(cause)`,
ends any guard still out with the same cause, and closes the connections,
newest first:

```ts
import { Resource } from "@sekhmet/lifetime";
import { definePanicRuntime } from "@sekhmet/panic";
import { Pool } from "@sekhmet/sync";
import { value, wait } from "@sekhmet/vow/mini";
import { unwrap } from "@sekhmet/enum/option/mini";
import { Ready } from "@sekhmet/enum/poll/mini";
import { assertEquals } from "@std/assert";

const closed: string[] = [];
let opened = 0;
const pool = new Pool({
	resource: new Resource<undefined, number, string>({
		init: () => {
			opened += 1;
			return opened;
		},
		deinit: (id, cause) => void closed.push(`${id}: ${cause}`),
	}),
	input: undefined,
	max: 2,
	panics: definePanicRuntime(),
	disposeCause: "returned",
});
const first = unwrap(value(pool.checkout())).unwrapCheckedOut();
const second = unwrap(value(pool.checkout())).unwrapCheckedOut();
second.end("returned");

await pool.lifetime.end("shutdown").wait();
assertEquals(closed, ["2: shutdown", "1: shutdown"]);
assertEquals(first.ending.poll(), Ready("shutdown"));
assertEquals((await wait(pool.checkout())).refused().unwrap(), "shutdown");
```

A holder that needs to finish its work first registers a cleanup on its
guard (`guard.defer(async () => …)`); the pool awaits it before the
connection's `deinit` runs.
