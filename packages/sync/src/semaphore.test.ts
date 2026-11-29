import { DispatchController } from "@sekhmet/dispatch";
import { isolate, union } from "@sekhmet/enum/core/mini";
import { Lifetime } from "@sekhmet/lifetime";
import {
	definePanicRuntime,
	Panic,
	type PanicRuntime,
	panic,
} from "@sekhmet/panic";
import {
	isPanicked,
	unwrap as unwrapOutcome,
	unwrapPanicked,
} from "@sekhmet/panic/outcome/mini";
import type { Vow } from "@sekhmet/vow";
import { map, poll, value as vowValue } from "@sekhmet/vow/mini";
import { assert, assertEquals, assertThrows } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Acquisition } from "@/src/acquisition/main/mod.ts";
import type { Permit } from "@/src/permit.ts";
import { Semaphore } from "@/src/semaphore.ts";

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

/** A settled vow's value; every vow here settles synchronously. */
function settled<T>(vow: Vow<T>): T {
	const current = vowValue(vow);
	assert(isolate(current, "Some"), "expected a settled vow");
	return union(current);
}

function semaphore(permits: number): {
	readonly semaphore: Semaphore<string>;
	readonly panics: PanicRuntime;
	readonly reported: unknown[];
} {
	const { panics, reported } = recordingPanics();
	return {
		semaphore: new Semaphore({ permits, panics, disposeCause: "released" }),
		panics,
		reported,
	};
}

Deno.test("a semaphore needs a non-negative whole number of permits", async (t) => {
	for (const permits of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
		await t.step(`${permits}`, () => {
			// Given: an invalid permit count
			// When: building a semaphore with it
			const thrown = assertThrows(() => {
				new Semaphore({
					permits,
					panics: definePanicRuntime(),
					disposeCause: "released",
				});
			});

			// Then: it panics, naming the problem
			assert(thrown instanceof Panic);
			assertEquals(thrown.name, "Panic (InvalidPermits)");
		});
	}
});

Deno.test("tryAcquire takes a free permit, and using gives it back", () => {
	// Given: a semaphore of two permits
	const { semaphore: subject } = semaphore(2);

	// When: two permits are taken inside a scope
	{
		using _first = subject.tryAcquire().unwrap();
		using _second = subject.tryAcquire().unwrap();

		// Then: none is left, so a third try gets None
		assertEquals(subject.available(), 0);
		assert(subject.tryAcquire().isNone());
	}

	// Then: leaving the scope gave both back
	assertEquals(subject.available(), 2);
});

Deno.test("acquire settles at once while a permit is free", () => {
	// Given: a semaphore of one free permit
	const { semaphore: subject } = semaphore(1);

	// When: acquiring
	const acquisition = settled(subject.acquire());

	// Then: it is acquired synchronously, and the permit is held
	assert(acquisition.isAcquired());
	assertEquals(subject.available(), 0);
	acquisition.unwrapAcquired().end("released");
	assertEquals(subject.available(), 1);
});

Deno.test("waiters are served first come, first served", () => {
	// Given: a semaphore of one held permit, and three waiters in order
	const { semaphore: subject } = semaphore(1);
	const held = subject.tryAcquire().unwrap();
	const served: string[] = [];
	const permits = new Map<string, Permit<string>>();
	for (const name of ["a", "b", "c"]) {
		map(subject.acquire(), (acquisition) => {
			served.push(name);
			permits.set(name, acquisition.unwrapAcquired());
		});
	}
	assertEquals(subject.waiting(), 3);

	// When: each holder releases in turn
	held.end("released");
	permits.get("a")?.end("released");
	permits.get("b")?.end("released");

	// Then: the waiters got the permit in the order they queued
	assertEquals(served, ["a", "b", "c"]);
	assertEquals(subject.waiting(), 0);
	assertEquals(subject.available(), 0);
});

Deno.test("tryAcquire never overtakes a waiter", () => {
	// Given: a semaphore of one held permit and one waiter
	const { semaphore: subject } = semaphore(1);
	const held = subject.tryAcquire().unwrap();
	const waiting = subject.acquire();

	// When: the permit is released, then someone tries to take one
	held.end("released");
	const barging = subject.tryAcquire();

	// Then: the released permit went straight to the waiter
	assert(settled(waiting).isAcquired());
	assert(barging.isNone());
	assertEquals(subject.available(), 0);
});

Deno.test("a cancelled waiter leaves the queue with the signal's value", () => {
	// Given: a semaphore of one held permit, and two waiters, the first cancellable
	const { semaphore: subject, panics } = semaphore(1);
	const held = subject.tryAcquire().unwrap();
	const timeout = new DispatchController<{ readonly afterMs: number }>({
		panics,
	});
	const first = subject.acquire({ signal: timeout.signal });
	const second = subject.acquire();

	// When: the first waiter's signal dispatches
	timeout.dispatch({ afterMs: 500 });

	// Then: it settles Cancelled with the value, and leaves the queue
	assertEquals(settled(first).cancelled().unwrap(), { afterMs: 500 });
	assertEquals(subject.waiting(), 1);

	// When: the held permit is released
	held.end("released");

	// Then: the next waiter gets it, and the cancelled one never does
	assert(settled(second).isAcquired());
	assert(settled(first).isCancelled());
});

Deno.test("a signal that dispatches after the grant changes nothing", () => {
	// Given: a waiter whose wait was granted
	const { semaphore: subject, panics } = semaphore(1);
	const held = subject.tryAcquire().unwrap();
	const timeout = new DispatchController<string>({ panics });
	const waiting = subject.acquire({ signal: timeout.signal });
	held.end("released");

	// When: its signal dispatches afterwards
	timeout.dispatch("too late");

	// Then: it keeps its permit
	assert(settled(waiting).isAcquired());
	assertEquals(subject.available(), 0);
});

Deno.test("a signal already dispatched cancels at once, even with a permit free", () => {
	// Given: a semaphore with a free permit and a dispatched signal
	const { semaphore: subject, panics } = semaphore(1);
	const cancel = new DispatchController<string>({ panics });
	cancel.dispatch("user left");

	// When: acquiring with it
	const acquisition = settled(subject.acquire({ signal: cancel.signal }));

	// Then: it is Cancelled, and the permit stays free
	assertEquals(acquisition.cancelled().unwrap(), "user left");
	assertEquals(subject.available(), 1);
});

Deno.test("a panic inside a guarded section still releases the permit, reported once", () => {
	// Given: a semaphore of one permit, a waiter queued behind the section
	const { semaphore: subject, panics, reported } = semaphore(1);
	const section = subject.tryAcquire().unwrap();
	const waiting = subject.acquire();

	// When: the section panics under `using`, caught at the caller's boundary
	const caught = panics.catchUnwind(() => {
		using _permit = section;
		panic({ name: "Bug", message: "the section broke", cause: undefined });
	});

	// Then: the panic reached the caller as Panicked, reported once
	const outcome = settled(caught);
	assert(isPanicked(outcome));
	assertEquals(reported, [unwrapPanicked(outcome)]);
	// Then: the permit was released, and the waiter got it
	assert(settled(waiting).isAcquired());
});

Deno.test("a waiter's continuation that panics is reported once, and the release goes on", () => {
	// Given: a held permit, a waiter whose continuation panics, and a waiter after it
	const { semaphore: subject, reported } = semaphore(1);
	const held = subject.tryAcquire().unwrap();
	const bug = new Error("continuation bug");
	let broken: Permit<string> | undefined;
	map(subject.acquire(), (acquisition) => {
		broken = acquisition.unwrapAcquired();
		throw bug;
	});
	const after = subject.acquire();

	// When: the holder releases, waking the broken waiter
	const report = held.end("released");

	// Then: the releaser's teardown is clean, and the panic was reported once
	assert(isolate(report.poll(), "Ready"));
	assertEquals(report.poll(), held.ended.poll());
	assertEquals(reported, [bug]);

	// When: the broken waiter's permit is released too
	broken?.end("released");

	// Then: the next waiter is served
	assert(settled(after).isAcquired());
});

Deno.test("a woken waiter that unwraps an already-reported Panicked is not reported again", () => {
	// Given: a panic already caught and reported, and a waiter that unwraps it when woken
	const { semaphore: subject, panics, reported } = semaphore(1);
	const held = subject.tryAcquire().unwrap();
	const failed = settled(
		panics.catchUnwind(() => {
			panic({ name: "Bug", message: "load failed", cause: undefined });
		}),
	);
	map(subject.acquire(), (acquisition) => {
		acquisition.unwrapAcquired().end("released");
		unwrapOutcome(failed);
	});

	// When: the holder releases, waking the waiter, whose unwrap rethrows the payload
	held.end("released");

	// Then: the hook saw the panic exactly once
	assert(isPanicked(failed));
	assertEquals(reported, [unwrapPanicked(failed)]);
	assertEquals(subject.available(), 1);
});

Deno.test("a permit adopted into a parent is released when the parent ends", () => {
	// Given: a request lifetime that adopts a permit
	const { semaphore: subject, panics } = semaphore(1);
	const request = new Lifetime<undefined, string>({ value: undefined, panics });
	const adoption = request.adopt({ child: subject.tryAcquire().unwrap() });
	assert(isolate(adoption, "Adopted"));

	// When: the request ends
	request.end("request done");

	// Then: the permit came back
	assertEquals(subject.available(), 1);
});

Deno.test("the permit's own cleanups run before it is given back", () => {
	// Given: a permit with a cleanup of its own, and a waiter
	const { semaphore: subject } = semaphore(1);
	const order: string[] = [];
	const permit = subject.tryAcquire().unwrap();
	permit.defer(() => void order.push("flush"));
	map(subject.acquire(), () => void order.push("next waiter"));

	// When: the permit ends
	permit.end("released");

	// Then: its cleanup ran while it was still held
	assertEquals(order, ["flush", "next waiter"]);
});

Deno.test("acquire's types: the reason is never without a signal", () => {
	// Given: a semaphore of string causes
	const { semaphore: subject, panics } = semaphore(1);
	const cancel = new DispatchController<number>({ panics });

	// When: acquiring with and without a signal
	const plain = subject.acquire();
	const cancellable = subject.acquire({ signal: cancel.signal });

	// Then: the reason type follows the signal, and the result is main
	assertType<IsExact<typeof plain, Vow<Acquisition<string, never>>>>(true);
	assertType<IsExact<typeof cancellable, Vow<Acquisition<string, number>>>>(
		true,
	);
	assert(settled(plain) instanceof Acquisition);
	assertEquals(poll(cancellable), poll(cancellable));
});

Deno.test("Acquisition's variance: covariant in the reason, invariant in the cause", () => {
	// Given: acquisitions of narrow types
	const narrowReason = settled(semaphore(1).semaphore.acquire());

	// When: widening the reason
	const wider: Acquisition<string, string> = narrowReason;

	// Then: it is accepted
	assert(wider.isAcquired());

	// When: widening the cause
	// @ts-expect-error: a permit that ends with a string can't take any cause
	const widerCause: Acquisition<unknown, never> = narrowReason;

	// Then: it is rejected at compile time
	assert(widerCause.isAcquired());

	// When: narrowing the reason
	const wide: Acquisition<string, string> = narrowReason;
	// @ts-expect-error: a reason of string can't stand in for never
	const narrowed: Acquisition<string, never> = wide;

	// Then: it is rejected at compile time
	assert(narrowed.isAcquired());
});
