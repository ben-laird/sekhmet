/**
 * A price client retrying a flaky upstream. Each `@sekhmet/effect` attempt
 * that fails is retried through `orElse` recursion, after a backoff that is
 * itself an effect: an `Async` sleep whose cleanup clears its timer. The
 * client gives up after its last attempt and falls back to a cached price
 * with `mapOr`; cancelling it mid-backoff clears the pending timer and makes
 * no further attempt; and the right-nested recursion stays stack-safe over
 * thousands of attempts. Results are read as `@sekhmet/enum` main `Result`s.
 * Time is `@std/testing`'s `FakeTime`, so no test waits on a real timer.
 *
 * @module
 */

import { Async, Ready } from "@sekhmet/effect/continuation";
import { Effect, Failure } from "@sekhmet/effect/effect";
import { Failed } from "@sekhmet/effect/effect-error";
import { type Fiber, fork } from "@sekhmet/effect/fiber";
import * as fiberError from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Err, Ok, Result } from "@sekhmet/enum/result";
import { assertEquals } from "@std/assert";
import { FakeTime } from "@std/testing/time";

/** A price, in cents, and whether it came from the upstream or the cache. */
interface Quote {
	/** The price, in cents */
	readonly cents: number;
	/** `"upstream"` for a fresh price, `"cache"` for the fallback */
	readonly source: "upstream" | "cache";
}

/** Why an upstream call failed, as the upstream answers. */
type UpstreamError = "503 Service Unavailable";

/** What a flaky upstream answers with while it is down. */
const UNAVAILABLE: UpstreamError = "503 Service Unavailable";

/** The price the upstream answers with once it is back, in cents. */
const FRESH_CENTS = 1_999;

/** A price upstream that fails a set number of times, then answers. */
interface FlakyUpstream {
	/** One call to the upstream, as an effect */
	readonly fetchPrice: Effect<void, number, UpstreamError>;
	/** When each call reached the upstream, in fake milliseconds */
	readonly calledAt: readonly number[];
}

/**
 * An upstream that answers {@link UNAVAILABLE} to its first `failures`
 * calls and {@link FRESH_CENTS} after that, logging when each call came.
 */
function flakyUpstream({ failures }: { failures: number }): FlakyUpstream {
	const calledAt: number[] = [];
	const fetchPrice = new Effect<void, number, UpstreamError>(() => {
		calledAt.push(Date.now());
		if (calledAt.length <= failures) return Ready(Err(Failed(UNAVAILABLE)));
		return Ready(Ok(FRESH_CENTS));
	});
	return { fetchPrice, calledAt };
}

/** How the client's backoff timers were used. */
interface BackoffTimers {
	/** How many backoff timers were started */
	started: number;
	/** How many were cleared before they fired */
	cleared: number;
}

/**
 * An effect that succeeds after `ms`, on a timer its cleanup clears, so a
 * fiber cancelled while it sleeps leaves no timer behind. It can't fail,
 * but it is generic in its error so a step that can follows it: `andThen`
 * doesn't widen the error (#220).
 */
function sleep<E>({
	ms,
	timers,
}: {
	readonly ms: number;
	readonly timers: BackoffTimers;
}): Effect<void, undefined, E> {
	return new Effect<void, undefined, E>(() => {
		return Async((resolve) => {
			timers.started++;
			const timer = setTimeout(() => resolve(Ready(Ok(undefined))), ms);
			return () => {
				timers.cleared++;
				clearTimeout(timer);
			};
		});
	});
}

/** How a client retries: how many attempts in all, and the first backoff. */
interface RetryPolicy {
	/** Attempts in all, the first included */
	readonly attempts: number;
	/** The backoff after the first failure; each later one doubles */
	readonly baseBackoffMs: number;
}

/**
 * Runs `attempt`, and on a typed failure sleeps and runs it again, up to
 * the policy's attempts, doubling the backoff each time. Its last failure
 * is the effect's. Each retry is the `orElse` fallback of the one before,
 * so the recursion nests to the right.
 */
function retrying<T, E>({
	attempt,
	policy,
	timers,
	attemptNumber = 1,
}: {
	readonly attempt: Effect<void, T, E>;
	readonly policy: RetryPolicy;
	readonly timers: BackoffTimers;
	readonly attemptNumber?: number;
}): Effect<void, T, E> {
	return attempt.orElse((error) => {
		if (attemptNumber >= policy.attempts) return Failure(error);
		const ms = policy.baseBackoffMs * 2 ** (attemptNumber - 1);
		return sleep<E>({ ms, timers }).andThen(() => {
			return retrying({
				attempt,
				policy,
				timers,
				attemptNumber: attemptNumber + 1,
			});
		});
	});
}

/** A fresh upstream price, as a quote. */
function freshQuote(cents: number): Quote {
	return { cents, source: "upstream" };
}

/** Forks `effect` on a fresh synchronous scheduler. */
function forkOnSync<T, E>(effect: Effect<void, T, E>): Fiber<void, T, E> {
	const runtime = new Runtime<void>({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
	return fork(runtime, effect);
}

/**
 * A fiber's result once it completes, viewed as a main `Result` of a main
 * `FiberError`: a fiber hands its joiners mini values.
 */
function resultOf<T, E>(
	fiber: Fiber<void, T, E>,
): Promise<Result<T, fiberError.FiberError<E>>> {
	return new Promise((resolve) => {
		fiber.join((result) => {
			resolve(Result.fromMini(result).mapErr(fiberError.FiberError.fromMini));
		});
	});
}

Deno.test("a flaky upstream is retried after doubling backoffs until it answers", async () => {
	// Given: fake time, and an upstream that fails twice, then answers
	/** Failed calls before the upstream answers. */
	const FAILURES = 2;

	/** The client's retry policy: four attempts, backing off 100 ms, then 200. */
	const POLICY: RetryPolicy = { attempts: 4, baseBackoffMs: 100 };

	using time = new FakeTime();
	const start = Date.now();
	const upstream = flakyUpstream({ failures: FAILURES });
	const timers: BackoffTimers = { started: 0, cleared: 0 };

	// When: the client fetches a quote, and its backoffs elapse
	const quote = retrying({
		attempt: upstream.fetchPrice,
		policy: POLICY,
		timers,
	}).map(freshQuote);
	const result = resultOf(forkOnSync(quote));
	await time.runAllAsync();

	// Then: it answered with the upstream's price on the third attempt
	assertEquals(
		await result,
		Ok(freshQuote(FRESH_CENTS)),
		"the client should answer with the upstream's price once it recovers",
	);

	// Then: the attempts came at 0, 100 and 300 ms, each backoff doubling
	assertEquals(
		upstream.calledAt.map((at) => at - start),
		[0, 100, 300],
		"each retry should wait twice as long as the one before",
	);

	assertEquals(
		timers,
		{ started: FAILURES, cleared: 0 },
		"each failure should start one backoff, and each should run out",
	);
});

Deno.test("a client out of attempts falls back to the cached price with mapOr", async () => {
	// Given: fake time, and an upstream that never recovers
	/** More failures than the client has attempts. */
	const FAILURES = Number.POSITIVE_INFINITY;

	/** The client's retry policy: three attempts. */
	const POLICY: RetryPolicy = { attempts: 3, baseBackoffMs: 100 };

	/** The last price the client saw, kept for when the upstream is down. */
	const CACHED: Quote = { cents: 1_899, source: "cache" };

	/** The runs of the retrying fetch: bare, and with the cache. */
	const RUNS = 2;

	using time = new FakeTime();
	const upstream = flakyUpstream({ failures: FAILURES });
	const timers: BackoffTimers = { started: 0, cleared: 0 };

	// When: the same retrying fetch runs twice, bare and with the cache as
	// its fallback, each giving up after its last attempt
	const retried = retrying({
		attempt: upstream.fetchPrice,
		policy: POLICY,
		timers,
	});
	const gaveUp = resultOf(forkOnSync(retried));
	const quote = retried.map(freshQuote).mapOr(CACHED, (fresh) => fresh);
	const fallenBack = resultOf(forkOnSync(quote));
	await time.runAllAsync();

	// Then: bare, the last attempt's failure is the client's
	assertEquals(
		await gaveUp,
		Err(fiberError.Failed(UNAVAILABLE)),
		"a client out of attempts should fail with the upstream's last answer",
	);

	// Then: with mapOr, it answers with the cached price instead
	assertEquals(
		await fallenBack,
		Ok(CACHED),
		"mapOr should replace the final failure with the cached price",
	);

	// Then: each run stopped after its attempts, backing off between them
	assertEquals(
		upstream.calledAt.length,
		POLICY.attempts * RUNS,
		"each run should stop after the policy's attempts",
	);

	assertEquals(
		timers.started,
		(POLICY.attempts - 1) * RUNS,
		"each run should back off between attempts, not after its last",
	);
});

Deno.test("cancelling a client mid-backoff clears its timer and makes no further attempt", async () => {
	// Given: fake time, and an upstream that never recovers
	/** The client's retry policy: five attempts, backing off a second. */
	const POLICY: RetryPolicy = { attempts: 5, baseBackoffMs: 1_000 };

	/** Long enough for every backoff the policy allows to have run out. */
	const LONG_AFTER_MS = 60_000;

	using time = new FakeTime();
	const upstream = flakyUpstream({ failures: Number.POSITIVE_INFINITY });
	const timers: BackoffTimers = { started: 0, cleared: 0 };
	const client = forkOnSync(
		retrying({ attempt: upstream.fetchPrice, policy: POLICY, timers }),
	);
	const result = resultOf(client);

	// When: the first attempt fails, and the client is cancelled while it
	// backs off
	const attemptsBeforeCancel = upstream.calledAt.length;
	client.cancel();
	await time.tickAsync(LONG_AFTER_MS);

	// Then: the fiber ended Cancelled, during its first backoff
	assertEquals(
		await result,
		Err(fiberError.Cancelled()),
		"a client cancelled mid-backoff should end Cancelled",
	);

	assertEquals(
		attemptsBeforeCancel,
		1,
		"the client should be in its first backoff when cancelled",
	);

	// Then: the backoff's timer was cleared, and no attempt came after
	assertEquals(
		timers,
		{ started: 1, cleared: 1 },
		"cancelling should clear the one pending backoff timer",
	);

	assertEquals(
		upstream.calledAt.length,
		attemptsBeforeCancel,
		"a cancelled client should never call the upstream again",
	);
});

Deno.test("right-nested retry recursion stays stack-safe over thousands of attempts", async () => {
	// Given: fake time, and an upstream that fails just short of the
	// client's attempts, with backoffs of 0 ms so only nesting depth grows
	/** Far deeper than a recursion on the call stack could go. */
	const ATTEMPTS = 10_000;

	/** The client's retry policy: every attempt, with no wait between. */
	const POLICY: RetryPolicy = { attempts: ATTEMPTS, baseBackoffMs: 0 };

	using time = new FakeTime();
	const upstream = flakyUpstream({ failures: ATTEMPTS - 1 });
	const timers: BackoffTimers = { started: 0, cleared: 0 };

	// When: the client retries until its last attempt answers
	const result = resultOf(
		forkOnSync(
			retrying({ attempt: upstream.fetchPrice, policy: POLICY, timers }),
		),
	);
	await time.runAllAsync();

	// Then: the last attempt's price came back, not a stack overflow
	assertEquals(
		await result,
		Ok(FRESH_CENTS),
		"10,000 nested retries should succeed without overflowing the stack",
	);

	assertEquals(
		upstream.calledAt.length,
		ATTEMPTS,
		"the client should have made every attempt",
	);
});
