import { DispatchController } from "@sekhmet/dispatch";
import { isolate, union } from "@sekhmet/enum/core/mini";
import { unwrap } from "@sekhmet/enum/option/mini";
import { isOk } from "@sekhmet/enum/result/mini";
import { Lifetime, Resource } from "@sekhmet/lifetime";
import {
	definePanicRuntime,
	Panic,
	type PanicRuntime,
	panic,
} from "@sekhmet/panic";
import { isPanicked, unwrapPanicked } from "@sekhmet/panic/outcome/mini";
import type { Vow } from "@sekhmet/vow";
import { map, value as vowValue, wait } from "@sekhmet/vow/mini";
import { assert, assertEquals, assertThrows } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Checkout } from "@/src/checkout/main/mod.ts";
import { Pool } from "@/src/pool.ts";

/** A connection the test resource hands out. */
interface Connection {
	readonly id: number;
}

/** A promise settled from outside, so a test decides when a start finishes. */
function deferred<T>(): {
	readonly promise: Promise<T>;
	readonly resolve: (value: T) => void;
	readonly reject: (reason: unknown) => void;
} {
	let resolve!: (value: T) => void;
	let reject!: (reason: unknown) => void;
	const promise = new Promise<T>((settle, fail) => {
		resolve = settle;
		reject = fail;
	});
	return { promise, resolve, reject };
}

/** A panic runtime that records what its hook reports. */
function recordingPanics(): {
	readonly panics: PanicRuntime;
	readonly reported: unknown[];
} {
	const panics = definePanicRuntime();
	const reported: unknown[] = [];
	panics.setHook(({ payload }) => {
		reported.push(payload);
	});
	return { panics, reported };
}

/** A settled vow's value, for checkouts that settle synchronously. */
function settled<T>(vow: Vow<T>): T {
	const current = vowValue(vow);
	assert(isolate(current, "Some"), "expected a settled vow");
	return union(current);
}

/**
 * A pool of numbered connections whose starts and teardowns are logged.
 * `init` may be replaced per start, to make one fail or wait.
 */
function connections({ max }: { readonly max: number }): {
	readonly pool: Pool<undefined, Connection, string>;
	readonly log: string[];
	readonly reported: unknown[];
	readonly panics: PanicRuntime;
	readonly nextInit: (
		init: (id: number) => Connection | Promise<Connection>,
	) => void;
} {
	const { panics, reported } = recordingPanics();
	const log: string[] = [];
	let count = 0;
	const inits: ((id: number) => Connection | Promise<Connection>)[] = [];
	const resource = new Resource<undefined, Connection, string>({
		init: () => {
			count += 1;
			const id = count;
			const init = inits.shift();
			log.push(`open ${id}`);
			return init === undefined ? { id } : init(id);
		},
		deinit: (connection, cause) => {
			log.push(`close ${connection.id}: ${cause}`);
		},
	});
	const pool = new Pool({
		resource,
		input: undefined,
		max,
		panics,
		disposeCause: "returned",
	});
	return {
		pool,
		log,
		reported,
		panics,
		nextInit: (init) => void inits.push(init),
	};
}

function idOf(guard: Lifetime<Connection, string>): number {
	return unwrap(guard.value()).id;
}

Deno.test("a pool needs a positive whole number for its max size", async (t) => {
	for (const max of [0, -1, 2.5]) {
		await t.step(`${max}`, () => {
			// Given: an invalid max size
			// When: building a pool with it
			const thrown = assertThrows(() => connections({ max }));

			// Then: it panics, naming the problem
			assert(thrown instanceof Panic);
			assertEquals(thrown.name, "Panic (InvalidPoolSize)");
		});
	}
});

Deno.test("a pool starts nothing until the first checkout", () => {
	// Given: a new pool
	const { pool, log } = connections({ max: 2 });

	// When: nothing is checked out
	// Then: no resource exists
	assertEquals(pool.size(), 0);
	assertEquals(log, []);
});

Deno.test("a returned resource is reused", () => {
	// Given: a pool of up to two connections
	const { pool, log } = connections({ max: 2 });

	// When: three checkouts run one after another
	const ids: number[] = [];
	for (let i = 0; i < 3; i++) {
		using guard = settled(pool.checkout()).expectCheckedOut("the pool is open");
		ids.push(idOf(guard));
	}

	// Then: one connection served them all
	assertEquals(ids, [1, 1, 1]);
	assertEquals(log, ["open 1"]);
	assertEquals(pool.size(), 1);
	assertEquals(pool.idle(), 1);
});

Deno.test("the most recently returned idle resource is reused first", () => {
	// Given: two connections, returned 2 then 1
	const { pool } = connections({ max: 2 });
	const first = settled(pool.checkout()).unwrapCheckedOut();
	const second = settled(pool.checkout()).unwrapCheckedOut();
	second.end("returned");
	first.end("returned");

	// When: checking one out
	using guard = settled(pool.checkout()).unwrapCheckedOut();

	// Then: it is the one returned last
	assertEquals(idOf(guard), 1);
});

Deno.test("a checkout beyond the max size waits for a returned resource", () => {
	// Given: a pool of two connections, both checked out
	const { pool, log } = connections({ max: 2 });
	const first = settled(pool.checkout()).unwrapCheckedOut();
	const second = settled(pool.checkout()).unwrapCheckedOut();
	const served: number[] = [];
	map(pool.checkout(), (checkout) => {
		const guard = checkout.unwrapCheckedOut();
		served.push(idOf(guard));
		guard.end("returned");
	});

	// When: nothing is returned yet
	// Then: the third checkout waits, and no third connection is opened
	assertEquals(served, []);
	assertEquals(pool.size(), 2);

	// When: the second connection is returned
	second.end("returned");

	// Then: the waiter gets that same connection
	assertEquals(served, [2]);
	assertEquals(log, ["open 1", "open 2"]);
	first.end("returned");
});

Deno.test("waiting checkouts are served first come, first served", () => {
	// Given: a pool of one connection, held, and three checkouts waiting
	const { pool } = connections({ max: 1 });
	const held = settled(pool.checkout()).unwrapCheckedOut();
	const served: string[] = [];
	for (const name of ["a", "b", "c"]) {
		map(pool.checkout(), (checkout) => {
			served.push(name);
			checkout.unwrapCheckedOut().end("returned");
		});
	}

	// When: the held connection is returned
	held.end("returned");

	// Then: each waiter was served in order
	assertEquals(served, ["a", "b", "c"]);
});

Deno.test("a cancelled checkout leaves the queue with the signal's value", () => {
	// Given: a pool of one held connection, and a cancellable checkout waiting
	const { pool, panics } = connections({ max: 1 });
	const held = settled(pool.checkout()).unwrapCheckedOut();
	const timeout = new DispatchController<string>({ panics });
	const waiting = pool.checkout({ signal: timeout.signal });

	// When: the signal dispatches
	timeout.dispatch("timed out");

	// Then: the checkout is Cancelled, and returning the connection leaves it idle
	assertEquals(settled(waiting).cancelled().unwrap(), "timed out");
	held.end("returned");
	assertEquals(pool.idle(), 1);
});

Deno.test("a start that panics is reported once and leaks no permit", () => {
	// Given: a pool of one connection whose first start panics
	const failing = connections({ max: 1 });
	failing.nextInit(() => {
		panic({ name: "Bug", message: "refused", cause: undefined });
	});

	// When: checking out from the failing pool
	const checkout = settled(failing.pool.checkout());

	// Then: it settles Panicked, reported once by the pool's boundary
	assert(checkout.isPanicked());
	assertEquals(failing.reported.length, 1);
	assertEquals(failing.reported[0], checkout.panicked().unwrap());
	assertEquals(failing.pool.size(), 0);

	// When: checking out again
	using guard = settled(failing.pool.checkout()).unwrapCheckedOut();

	// Then: the permit came back, so a new connection starts
	assertEquals(idOf(guard), 2);
	assertEquals(failing.log, ["open 1", "open 2"]);
	assertEquals(failing.reported.length, 1);
});

Deno.test("a dependent that unwraps a Panicked checkout is not reported again", async () => {
	// Given: a pool whose start rejects later, and a dependent that unwraps the checkout
	const { pool, reported, nextInit } = connections({ max: 1 });
	const start = deferred<Connection>();
	nextInit(() => start.promise);
	const checkout = pool.checkout();
	map(checkout, (settled) => settled.unwrapCheckedOut());

	// When: the start rejects, and the dependent rethrows its payload
	start.reject(
		new Panic({ name: "Bug", message: "refused", cause: undefined }),
	);
	const settled = await wait(checkout);

	// Then: the hook saw the panic exactly once
	assert(settled.isPanicked());
	assertEquals(reported, [settled.panicked().unwrap()]);
});

Deno.test("an async start that panics leaks no permit either", async () => {
	// Given: a pool of one connection whose first start rejects later
	const { pool, reported, nextInit } = connections({ max: 1 });
	const start = deferred<Connection>();
	nextInit(() => start.promise);
	const first = pool.checkout();
	const second = pool.checkout();

	// When: the start rejects
	start.reject(
		new Panic({ name: "Bug", message: "refused", cause: undefined }),
	);

	// Then: the first checkout is Panicked, reported once
	const checkout = await wait(first);
	assert(checkout.isPanicked());
	assertEquals(reported.length, 1);

	// Then: the waiting checkout got the permit and a new connection
	const next = (await wait(second)).unwrapCheckedOut();
	assertEquals(idOf(next), 2);
	next.end("returned");
});

Deno.test("a panic inside a guarded section returns the resource, reported once", () => {
	// Given: a pool of one connection, and a waiter behind the section
	const { pool, panics, reported } = connections({ max: 1 });
	const guard = settled(pool.checkout()).unwrapCheckedOut();
	const waiting = pool.checkout();

	// When: the section panics under `using`, caught at the caller's boundary
	const caught = panics.catchUnwind(() => {
		using _conn = guard;
		panic({ name: "Bug", message: "query broke", cause: undefined });
	});

	// Then: the panic was reported once, by the caller's boundary
	const outcome = settled(caught);
	assert(isPanicked(outcome));
	assertEquals(reported, [unwrapPanicked(outcome)]);
	// Then: the connection went back, and the waiter got it
	assertEquals(idOf(settled(waiting).unwrapCheckedOut()), 1);
});

Deno.test("shutdown refuses checkouts, revokes guards and tears down newest first", async () => {
	// Given: a full pool of two connections, one held with an async cleanup, and a waiter
	const { pool, log, panics } = connections({ max: 2 });
	const first = settled(pool.checkout()).unwrapCheckedOut();
	settled(pool.checkout()).unwrapCheckedOut().end("returned");
	const second = settled(pool.checkout()).unwrapCheckedOut();
	first.defer(async (cause) => {
		await Promise.resolve();
		log.push(`holder of 1 finished: ${cause}`);
	});
	const timeout = new DispatchController<string>({ panics });
	const waiting = pool.checkout({ signal: timeout.signal });

	// When: the pool's lifetime ends
	const ended = pool.lifetime.end("shutdown");

	// Then: the waiter is refused with the pool's cause, not cancelled
	assertEquals(settled(waiting).refused().unwrap(), "shutdown");
	// Then: a new checkout is refused too
	assertEquals(settled(pool.checkout()).refused().unwrap(), "shutdown");

	// When: the teardown finishes
	const report = await ended.wait();

	// Then: connection 2 (newest) closed first; connection 1's guard ended first
	assert(isOk(report));
	assertEquals(log, [
		"open 1",
		"open 2",
		"close 2: shutdown",
		"holder of 1 finished: shutdown",
		"close 1: shutdown",
	]);
	assertEquals(first.ending.poll(), pool.lifetime.ending.poll());
	assertEquals(second.ending.poll(), pool.lifetime.ending.poll());
	assertEquals(pool.size(), 0);
});

Deno.test("shutdown awaits a start in flight, then tears it down", async () => {
	// Given: a pool whose only start is still in flight
	const { pool, log, nextInit } = connections({ max: 1 });
	const start = deferred<Connection>();
	nextInit((id) => start.promise.then(() => ({ id })));
	const checkout = pool.checkout();

	// When: the pool ends before the start finishes
	const ended = pool.lifetime.end("shutdown");

	// Then: the pool's teardown waits for the start
	await Promise.resolve();
	assert(isolate(ended.poll(), "Pending"));

	// When: the start finishes
	start.resolve({ id: 1 });
	await ended.wait();

	// Then: the checkout is refused, and the late connection was torn down before the pool ended
	assertEquals((await wait(checkout)).refused().unwrap(), "shutdown");
	assertEquals(log, ["open 1", "close 1: shutdown"]);
	assertEquals(pool.size(), 0);
});

Deno.test("a pool adopted into an app ends with it", async () => {
	// Given: an app lifetime that owns a pool with one idle connection
	const { pool, log, panics } = connections({ max: 1 });
	const app = new Lifetime<undefined, string>({ value: undefined, panics });
	app.adopt({ child: pool.lifetime });
	settled(pool.checkout()).unwrapCheckedOut().end("returned");

	// When: the app ends
	await app.end("app shutdown").wait();

	// Then: the pool's connection was closed with the app's cause
	assertEquals(log, ["open 1", "close 1: app shutdown"]);
});

Deno.test("checkout's types: the reason follows the signal, and the result is main", () => {
	// Given: a pool of string causes
	const { pool, panics } = connections({ max: 1 });
	const cancel = new DispatchController<number>({ panics });

	// When: checking out with and without a signal
	const plain = pool.checkout();
	const cancellable = pool.checkout({ signal: cancel.signal });

	// Then: the types say so
	assertType<IsExact<typeof plain, Vow<Checkout<Connection, string, never>>>>(
		true,
	);
	assertType<
		IsExact<typeof cancellable, Vow<Checkout<Connection, string, number>>>
	>(true);
	assert(settled(plain) instanceof Checkout);
});

Deno.test("Checkout's variance: covariant in the resource and reason, invariant in the cause", () => {
	// Given: a checkout of narrow types
	const { pool } = connections({ max: 1 });
	const narrow = settled(pool.checkout());

	// When: widening the resource and the reason
	const wider: Checkout<{ readonly id: number } | null, string, string> =
		narrow;

	// Then: it is accepted
	assert(wider.isCheckedOut());

	// When: widening the cause
	// @ts-expect-error: a guard that ends with a string can't take any cause
	const widerCause: Checkout<Connection, unknown, never> = narrow;

	// Then: it is rejected at compile time
	assert(widerCause.isCheckedOut());

	// When: narrowing the reason
	// @ts-expect-error: a reason of string can't stand in for never
	const narrowed: Checkout<Connection, string, never> = wider;

	// Then: it is rejected at compile time
	assert(narrowed.isCheckedOut());
});
