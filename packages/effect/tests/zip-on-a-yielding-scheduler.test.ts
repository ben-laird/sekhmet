/**
 * `zip` on a yielding schedule: two timed lookups run on their own fibers,
 * scheduled with `microtask()` or `batched()` under fake time. Zip succeeds
 * with both values in argument order, whichever finishes first; when one
 * fails it fails at once, without waiting for the other, and cancels it so
 * its cleanup runs. Exercises `@sekhmet/effect`'s effect, effect error,
 * continuation, fiber, runtime and scheduler, on `@std/testing`'s fake time.
 */

import { Async, Ready } from "@sekhmet/effect/continuation";
import { Effect, type EffectResult } from "@sekhmet/effect/effect";
import { Failed } from "@sekhmet/effect/effect-error";
import { fork } from "@sekhmet/effect/fiber";
import type { FiberResult } from "@sekhmet/effect/fiber-error";
import * as miniFiberError from "@sekhmet/effect/fiber-error/mini";
import { Runtime } from "@sekhmet/effect/runtime";
import {
	batched,
	microtask,
	type ScheduleFn,
	Scheduler,
} from "@sekhmet/effect/scheduler";
import * as miniResult from "@sekhmet/enum/result/mini";
import { assertEquals } from "@std/assert";
import { FakeTime } from "@std/testing/time";

/** What a lookup fails with. */
type LookupError = "posts unavailable";

/** The yielding schedules each scenario runs on. */
const SCHEDULES: readonly { name: string; schedule: () => ScheduleFn }[] = [
	{ name: "microtask", schedule: microtask },
	{ name: "batched", schedule: batched },
];

/** What the user lookup finds. */
const USER = "Ada";

/** What the posts lookup finds. */
const POSTS = ["first post"];

/** What the failing posts lookup fails with. */
const POSTS_UNAVAILABLE: LookupError = "posts unavailable";

/** Rounds of zero-delay work a yielding schedule may defer before it settles. */
const FLUSHES = 10;

/**
 * A lookup that settles with `result` after `ms` on a timer; its cleanup
 * clears the timer and logs `released`.
 */
function lookup<T>({
	ms,
	result,
	released,
	log,
}: {
	ms: number;
	result: EffectResult<T, LookupError>;
	released: string;
	log: string[];
}): Effect<void, T, LookupError> {
	return new Effect(() => {
		return Async((resolve) => {
			const timer = setTimeout(() => resolve(Ready(result)), ms);
			return () => {
				log.push(released);
				clearTimeout(timer);
			};
		});
	});
}

/** Forks `effect` on a fresh runtime with `schedule`, collecting its result. */
function forkAndCollect<T>({
	schedule,
	effect,
}: {
	schedule: ScheduleFn;
	effect: Effect<void, T, LookupError>;
}): FiberResult<T, LookupError>[] {
	const results: FiberResult<T, LookupError>[] = [];
	const runtime = new Runtime<void>({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule }) },
	});
	fork(runtime, effect).join((result) => void results.push(result));
	return results;
}

/**
 * Advances fake time by `ms`, then lets the schedule run the turns it
 * deferred to microtasks and zero-delay timers.
 */
async function elapse({
	time,
	ms,
}: {
	time: FakeTime;
	ms: number;
}): Promise<void> {
	await time.tickAsync(ms);
	for (let flush = 0; flush < FLUSHES; flush++) {
		await time.tickAsync(0);
	}
}

Deno.test("zip on a yielding schedule succeeds with both values in argument order", async (t) => {
	for (const { name, schedule } of SCHEDULES) {
		await t.step(name, async () => {
			// Given: fake time, and a user lookup slower than the posts lookup
			/** How long the slower, left-hand lookup takes, in milliseconds. */
			const SLOW_MS = 30;

			/** How long the faster, right-hand lookup takes, in milliseconds. */
			const FAST_MS = 10;

			using time = new FakeTime();
			const log: string[] = [];
			const user = lookup({
				ms: SLOW_MS,
				result: miniResult.Ok(USER),
				released: "user released",
				log,
			});
			const posts = lookup({
				ms: FAST_MS,
				result: miniResult.Ok(POSTS),
				released: "posts released",
				log,
			});

			// When: they are zipped, and both finish
			const results = forkAndCollect({
				schedule: schedule(),
				effect: user.zip(posts),
			});
			await elapse({ time, ms: SLOW_MS });

			// Then: the tuple follows argument order, not finishing order
			assertEquals(
				results,
				[miniResult.Ok<[left: string, right: string[]]>([USER, POSTS])],
				"zip should succeed with [left, right] whichever finishes first",
			);

			assertEquals(log, [], "no lookup should be released when both succeed");
		});
	}
});

Deno.test("zip on a yielding schedule fails fast and releases the other lookup", async (t) => {
	for (const { name, schedule } of SCHEDULES) {
		await t.step(name, async () => {
			// Given: fake time, and a user lookup far slower than a failing posts lookup
			/** How long the user lookup would take, in milliseconds. */
			const USER_MS = 1_000;

			/** When the posts lookup fails, in milliseconds. */
			const FAIL_MS = 20;

			using time = new FakeTime();
			const log: string[] = [];
			const user = lookup({
				ms: USER_MS,
				result: miniResult.Ok(USER),
				released: "user released",
				log,
			});
			const posts = lookup<string[]>({
				ms: FAIL_MS,
				result: miniResult.Err(Failed(POSTS_UNAVAILABLE)),
				released: "posts released",
				log,
			});

			// When: they are zipped, and only the posts lookup's time passes
			const results = forkAndCollect({
				schedule: schedule(),
				effect: user.zip(posts),
			});
			await elapse({ time, ms: FAIL_MS });

			// Then: zip has already failed with the posts error
			assertEquals(
				results,
				[miniResult.Err(miniFiberError.Failed(POSTS_UNAVAILABLE))],
				"zip should fail with the first failure without waiting for the other side",
			);

			// Then: the still-pending user lookup was cancelled and released
			assertEquals(
				log,
				["user released"],
				"zip should cancel the other lookup and run its cleanup",
			);
		});
	}
});
