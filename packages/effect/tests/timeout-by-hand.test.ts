/**
 * A timeout built by hand from the fiber primitives: an effect forks its
 * work and a sleep with `ctx.fork`, the first to finish cancels the other,
 * and the effect waits on the work with `joinEffect`. The loser's cleanup
 * runs, and a timed-out joiner sees `Failed(Cancelled())`. The file also
 * pins what a cancelled `joinEffect` waiter leaves behind on its target.
 * Exercises `@sekhmet/effect`'s effect, continuation, fiber, runtime and
 * scheduler, on `@std/testing`'s fake time.
 */

import { Async, Ready } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";
import { Fiber, fork } from "@sekhmet/effect/fiber";
import type { FiberResult } from "@sekhmet/effect/fiber-error";
import * as miniFiberError from "@sekhmet/effect/fiber-error/mini";
import { FiberState } from "@sekhmet/effect/fiber-state";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import * as miniResult from "@sekhmet/enum/result/mini";
import { getStructParams } from "@sekhmet/primordials/struct";
import { assertEquals } from "@std/assert";
import { FakeTime } from "@std/testing/time";

/** How long the hand-built timeout waits for the lookup, in milliseconds. */
const TIMEOUT_MS = 100;

/** What the lookup finds. */
const PROFILE = "Ada";

/** A runtime on the sync schedule, so each fiber runs as soon as it can. */
function syncRuntime(): Runtime<void> {
	return new Runtime({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
}

/**
 * An effect that waits `ms` on a timer, then succeeds with `value`; its
 * cleanup clears the timer and logs `released`.
 */
function delayed<T>({
	ms,
	value,
	released,
	log,
}: {
	ms: number;
	value: T;
	released: string;
	log: string[];
}): Effect<void, T, never> {
	return new Effect(() => {
		return Async((resolve) => {
			const timer = setTimeout(() => {
				resolve(Ready(miniResult.Ok(value)));
			}, ms);
			return () => {
				log.push(released);
				clearTimeout(timer);
			};
		});
	});
}

/**
 * The timeout under test: forks `work` and a sleep of `ms`, lets the first
 * to finish cancel the other, and waits on the work.
 */
function withTimeout<T, E>({
	work,
	ms,
	log,
}: {
	work: Effect<void, T, E>;
	ms: number;
	log: string[];
}): Effect<void, T, miniFiberError.FiberError<E>> {
	return new Effect<void, Fiber<void, T, E>, miniFiberError.FiberError<E>>(
		(_input, ctx) => {
			const worker = Fiber.fromMini(ctx.fork<void, T, E>(work, undefined));
			const sleep = delayed({
				ms,
				value: undefined,
				released: "timer cleared",
				log,
			});
			const timer = Fiber.fromMini(
				ctx.fork<void, undefined, never>(sleep, undefined),
			);
			timer.join(() => worker.cancel());
			worker.join(() => timer.cancel());
			return Ready(miniResult.Ok(worker));
		},
	).andThen((worker) => worker.joinEffect());
}

/** Forks `effect` and collects its result once it completes. */
function forkAndCollect<T, E>({
	runtime,
	effect,
}: {
	runtime: Runtime<void>;
	effect: Effect<void, T, E>;
}): { fiber: Fiber<void, T, E>; results: FiberResult<T, E>[] } {
	const results: FiberResult<T, E>[] = [];
	const fiber = fork(runtime, effect);
	fiber.join((result) => void results.push(result));
	return { fiber, results };
}

/** The finalizers still registered on a suspended fiber. */
function registeredFinalizers<I, T, E>(fiber: Fiber<I, T, E>): number {
	const state = FiberState.fromMini(getStructParams(fiber).fiberState);
	const waiting = state.suspended().expect("the target should still wait");
	return waiting.finalizers.length;
}

/** An effect that waits forever, until it is cancelled. */
function waitingForever(): Effect<void, never, never> {
	return new Effect(() => Async(() => undefined));
}

Deno.test("a lookup slower than the timeout is cancelled, and the joiner sees Cancelled", () => {
	// Given: fake time, and a lookup that takes ten times the timeout
	using time = new FakeTime();
	const log: string[] = [];
	const lookup = delayed({
		ms: TIMEOUT_MS * 10,
		value: PROFILE,
		released: "lookup released",
		log,
	});

	// Given: the lookup raced against the timeout
	const { results } = forkAndCollect({
		runtime: syncRuntime(),
		effect: withTimeout({ work: lookup, ms: TIMEOUT_MS, log }),
	});

	// When: the timeout elapses
	time.tick(TIMEOUT_MS);

	// Then: the lookup is released, and the joiner sees it cancelled
	assertEquals(
		log,
		["lookup released"],
		"the timeout should cancel the lookup and run its cleanup",
	);

	assertEquals(
		results,
		[miniResult.Err(miniFiberError.Failed(miniFiberError.Cancelled<never>()))],
		"a timed-out joiner should fail with the lookup's Cancelled error",
	);
});

Deno.test("a lookup faster than the timeout wins, and the timer is cleared", () => {
	// Given: fake time, and a lookup that takes a tenth of the timeout
	using time = new FakeTime();
	const log: string[] = [];
	const lookup = delayed({
		ms: TIMEOUT_MS / 10,
		value: PROFILE,
		released: "lookup released",
		log,
	});

	// Given: the lookup raced against the timeout
	const { results } = forkAndCollect({
		runtime: syncRuntime(),
		effect: withTimeout({ work: lookup, ms: TIMEOUT_MS, log }),
	});

	// When: the lookup finishes
	time.tick(TIMEOUT_MS / 10);

	// Then: the timer is cleared, and the joiner sees the profile
	assertEquals(
		log,
		["timer cleared"],
		"the lookup's win should cancel the sleep and clear its timer",
	);

	assertEquals(
		results,
		[miniResult.Ok(PROFILE)],
		"the joiner should succeed with the lookup's value",
	);
});

Deno.test("a cancelled joinEffect waiter leaves its finalizer on the target (today)", () => {
	// Given: a target that waits forever, and a fiber waiting on it
	const runtime = syncRuntime();
	const target = fork(runtime, waitingForever());
	const waiter = fork(runtime, target.joinEffect());

	// When: the waiter is cancelled
	waiter.cancel();

	// Then: joinEffect has no cleanup, so the target still holds the
	// cancelled waiter's finalizer (#217)
	assertEquals(
		registeredFinalizers(target),
		1,
		"today the cancelled waiter's finalizer stays registered on the target",
	);

	target.cancel();
});

Deno.test({
	// joinEffect leaks a cancelled waiter's finalizer: #217
	ignore: true,
	name: "a cancelled joinEffect waiter unregisters its finalizer from the target",
	fn: () => {
		// Given: a target that waits forever, and a fiber waiting on it
		const runtime = syncRuntime();
		const target = fork(runtime, waitingForever());
		const waiter = fork(runtime, target.joinEffect());

		// When: the waiter is cancelled
		waiter.cancel();

		// Then: the target no longer holds the waiter's finalizer
		assertEquals(
			registeredFinalizers(target),
			0,
			"a cancelled waiter should leave no finalizer on the target",
		);

		target.cancel();
	},
});
