/**
 * `@sekhmet/effect` fibers driven by `@sekhmet/dispatch` signals. A fiber
 * waits on a `DispatchSignal` through `whenDispatched`, with the listener's
 * `Unsubscribe` as its async work's cleanup, so cancelling the fiber
 * unsubscribes it. A platform `AbortSignal` from `toAbortSignal` cancels
 * another fiber. Under the `sync` schedule, a finalizer that dispatches
 * again runs re-entrantly, and the fiber it wakes completes before the
 * outer dispatch returns.
 *
 * @module
 */

import { DispatchController, type DispatchSignal } from "@sekhmet/dispatch";
import { Async, Ready } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import { Cancelled } from "@sekhmet/effect/fiber-error";
import { sync } from "@sekhmet/effect/scheduler";
import { Some } from "@sekhmet/enum/option";
import { Err, Ok } from "@sekhmet/enum/result";
import { assert, assertEquals } from "@std/assert";
import {
	effectRuntime,
	fiberToVow,
	recordingPanicRuntime,
	untilCancelled,
} from "../support/mod.ts";

/** The order a worker receives. */
const ORDER = "order #1";

/** Why the app shuts down. */
const SHUTDOWN = "shutdown";

/**
 * An effect that waits for `signal` to dispatch and succeeds with its value.
 * Its async work's cleanup unsubscribes the listener, and records whether
 * the unsubscribe removed it.
 *
 * @param options.signal The signal to wait on
 * @param options.unsubscribed Where the cleanup records each unsubscribe's
 *   result: `true` when it removed a listener that hadn't run
 * @returns The waiting effect
 */
function awaitDispatch<T>({
	signal,
	unsubscribed,
}: {
	readonly signal: DispatchSignal<T>;
	readonly unsubscribed: boolean[];
}): Effect<void, T, never> {
	return new Effect<void, T, never>(() => {
		return Async((resolve) => {
			const unsubscribe = signal.whenDispatched((value) => {
				resolve(Ready(Ok(value)));
			});
			return () => void unsubscribed.push(unsubscribe());
		});
	});
}

Deno.test("a fiber waiting on a dispatch signal resumes with the dispatched value", () => {
	// Given: a worker fiber waiting on the orders signal
	const { panics, reported } = recordingPanicRuntime();
	const orders = new DispatchController<string>({ panics });
	const unsubscribed: boolean[] = [];
	const worker = fork(
		effectRuntime(sync()),
		awaitDispatch({ signal: orders.signal, unsubscribed }),
	);
	const received = fiberToVow(worker);
	const pendingBeforeDispatch = received.isPending();

	// When: an order is dispatched
	orders.dispatch(ORDER);

	// Then: the worker waited, then succeeded with the order, inside the
	// dispatch, without ever unsubscribing
	assert(
		pendingBeforeDispatch,
		"the worker should wait until the signal dispatches",
	);

	assertEquals(
		received.poll().expectReady("a sync worker should resume inside dispatch"),
		Ok(ORDER),
		"the worker should succeed with the dispatched value",
	);

	assertEquals(
		unsubscribed,
		[],
		"a worker that resumed should not run its cleanup",
	);

	assertEquals(reported, [], "nothing should panic on the way");
});

Deno.test("an AbortSignal from toAbortSignal cancels a fiber, and cancelling a waiting fiber unsubscribes its listener", () => {
	// Given: an app's shutdown controller, and its signal for the platform
	const { panics, reported } = recordingPanicRuntime();
	const shutdown = new DispatchController<string>({ panics });
	const abort = shutdown.signal.toAbortSignal();
	const runtime = effectRuntime(sync());

	// Given: a worker waiting on orders, and a server running until cancelled
	const orders = new DispatchController<string>({ panics });
	const unsubscribed: boolean[] = [];
	const worker = fork(
		runtime,
		awaitDispatch({ signal: orders.signal, unsubscribed }),
	);
	const server = fork(runtime, untilCancelled({ onCancel: () => undefined }));
	const workerResult = fiberToVow(worker);
	const serverResult = fiberToVow(server);

	// Given: the shutdown signal cancels the worker directly, and the
	// server through the platform AbortSignal
	shutdown.signal.whenDispatched(() => {
		worker.cancel();
		return undefined;
	});
	abort.addEventListener("abort", () => server.cancel(), { once: true });

	// When: the app shuts down, and an order arrives afterwards
	shutdown.dispatch(SHUTDOWN);
	orders.dispatch(ORDER);

	// Then: both fibers were cancelled
	assertEquals(
		serverResult.poll().expectReady("the abort should cancel the server"),
		Err(Cancelled()),
		"the AbortSignal should cancel the server fiber",
	);

	assertEquals(
		workerResult.poll().expectReady("the shutdown should cancel the worker"),
		Err(Cancelled()),
		"the shutdown should cancel the waiting worker",
	);

	// Then: cancelling the worker unsubscribed its listener, so the late
	// order reached no one
	assertEquals(
		unsubscribed,
		[true],
		"the worker's cleanup should remove its listener before the signal dispatches",
	);

	assertEquals(reported, [], "nothing should panic on the way");
});

Deno.test("under sync, a finalizer that dispatches again wakes the next fiber before the outer dispatch returns", () => {
	// Given: two stages of a pipeline, each a fiber waiting on its own signal
	/** What the first stage passes on to the second. */
	const HANDOFF = "parsed order #1";

	const { panics, reported } = recordingPanicRuntime();
	const runtime = effectRuntime(sync());
	const parse = new DispatchController<string>({ panics });
	const ship = new DispatchController<string>({ panics });
	const unsubscribed: boolean[] = [];
	const parser = fork(
		runtime,
		awaitDispatch({ signal: parse.signal, unsubscribed }),
	);
	const shipper = fork(
		runtime,
		awaitDispatch({ signal: ship.signal, unsubscribed }),
	);
	const log: string[] = [];

	// Given: the parser's finalizer re-dispatches its own signal, then hands
	// off to the shipper
	const redispatched: unknown[] = [];
	parser.join(() => {
		redispatched.push(parse.dispatch(ORDER));
		ship.dispatch(HANDOFF);
		log.push("parser finalizer returned");
	});
	shipper.join(() => void log.push("shipper completed"));

	// When: the first order is dispatched
	parse.dispatch(ORDER);
	log.push("outer dispatch returned");

	// Then: the re-dispatch was a no-op returning the first value
	assertEquals(
		redispatched,
		[Some(ORDER)],
		"dispatching again from a finalizer should return the value already there",
	);

	// Then: the shipper ran after the finalizer that woke it returned, yet
	// before the outer dispatch returned
	assertEquals(
		log,
		[
			"parser finalizer returned",
			"shipper completed",
			"outer dispatch returned",
		],
		"a fiber woken from a finalizer should run once the finalizer returns, inside the outer dispatch",
	);

	assertEquals(
		fiberToVow(shipper).poll().expectReady("the shipper should be done"),
		Ok(HANDOFF),
		"the shipper should succeed with the handed-off value",
	);

	assertEquals(reported, [], "nothing should panic on the way");
});
