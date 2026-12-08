/**
 * A circuit breaker shared by jobs: what a run's cancellation does to a guarded
 * call in flight, and how parallel jobs share one half-open breaker's single
 * trial. The scenarios exercise `@sekhmet/breaker` guarding one of its
 * recoveries, called from `@sekhmet/job` jobs whose run is
 * cancelled by an `@sekhmet/lifetime` app ending.
 */

import {
	Blocked,
	Breaker,
	type Clock,
	consecutiveFailures,
	cooldown,
	Failed,
	failClosed,
	type GuardError,
	HalfOpen,
	Open,
	type Turnaway,
} from "@sekhmet/breaker";
import { fail, fromPromise, type Recovery } from "@sekhmet/breaker/recovery";
import { FailedOpen } from "@sekhmet/enum/failure-mode";
import * as result from "@sekhmet/enum/result";
import {
	Cancelled,
	defineJobs,
	type JobEnd,
	type Roots,
	runJobs,
	Succeeded,
} from "@sekhmet/job";
import { Lifetime } from "@sekhmet/lifetime";
import type { PanicBoundary } from "@sekhmet/panic";
import { Ok, type Outcome } from "@sekhmet/panic/outcome";
import { assert, assertEquals } from "@std/assert";
import {
	fakeClock,
	recordingPanicRuntime,
	untilAborted,
} from "../support/mod.ts";

/** What the app's lifetime ends with. */
type AppCause = "shutdown";

/** The cause the app ends with while a call is in flight. */
const SHUTDOWN: AppCause = "shutdown";

/** Why the calls that trip a breaker fail. */
const TIMEOUT = "timeout";

/** The item a single quote job prices. */
const SKU = "apple";

/** The items a family prices in parallel, one job each. */
const SKUS = ["apple", "pear", "plum", "fig"];

/** How long a tripped breaker stays open before it lets a trial through. */
const COOLDOWN_MS = 1_000;

/** The stand-in a turned-away call is answered with. */
const CACHED_PRICE = 40;

/** A quote call: the item to price, and the signal that cancels the call. */
interface QuoteRequest {
	/** The item to price */
	readonly sku: string;
	/** Aborts when the caller stops waiting; a repair may ignore it */
	readonly signal: AbortSignal;
}

/** The guarded quote call, as the jobs see it through `meta`. */
type GuardedQuote = Recovery<
	QuoteRequest,
	number,
	GuardError<unknown, Turnaway>
>;
// {}

/** A guarded quote call that answers a turned-away call with a stand-in. */
type CachedQuote = Recovery<string, number, GuardError<unknown, never>>;

/** What the run shares with every job: the one guarded quote call. */
interface QuoteMeta {
	/** The quote call, behind the breaker every job shares */
	readonly fetchQuote: GuardedQuote;
}

/** What each guarded call settled with, as a job body saw it. */
type Seen = Outcome<result.Result<number, GuardError<unknown, Turnaway>>>;

/**
 * A breaker that trips on `threshold` failures in a row, after
 * `threshold - 1` of them, so the next failure opens it.
 */
async function breakerOneFailureFromTripping({
	threshold,
	panics,
	clock,
}: {
	readonly threshold: number;
	readonly panics: PanicBoundary;
	readonly clock: Clock;
}): Promise<Breaker> {
	const breaker = new Breaker({
		clock,
		panics,
		trips: consecutiveFailures(threshold),
	});
	const timingOut = breaker.guard({
		recovery: fail<string, string>(TIMEOUT),
		whenOpen: failClosed,
	});
	for (let failures = 1; failures < threshold; failures++) {
		await timingOut.run(SKU).wait();
	}
	return breaker;
}

/**
 * A breaker tripped by one failure, with the clock moved past its cooldown,
 * so the next call it admits is the half-open trial.
 */
async function trippedBreakerPastCooldown({
	panics,
	clock,
	advance,
}: {
	readonly panics: PanicBoundary;
	readonly clock: Clock;
	readonly advance: (ms: number) => void;
}): Promise<Breaker> {
	const breaker = new Breaker({
		clock,
		panics,
		trips: consecutiveFailures(1),
		probes: cooldown(COOLDOWN_MS),
	});
	await breaker
		.guard({ recovery: fail<string, string>(TIMEOUT), whenOpen: failClosed })
		.run(SKU)
		.wait();
	// {}
	advance(COOLDOWN_MS);
	return breaker;
}

/** A guarded quote call, and a promise that resolves once its repair runs. */
interface InFlightQuote {
	/** The guarded quote call */
	readonly fetchQuote: GuardedQuote;
	/** Resolves once the call reaches the dependency */
	readonly calling: Promise<void>;
}

/**
 * A quote call behind `breaker` whose repair waits on the call's signal and
 * rejects with its reason, as a well-behaved dependency client does.
 */
function quoteCallThatWaitsUntilCancelled({
	breaker,
	panics,
}: {
	readonly breaker: Breaker;
	readonly panics: PanicBoundary;
}): InFlightQuote {
	const { promise: calling, resolve: called } = Promise.withResolvers<void>();
	const fetchQuote = breaker.guard({
		recovery: fromPromise<QuoteRequest, number>({
			repair: ({ signal }) => {
				called();
				return untilAborted(signal);
			},
			panics,
		}),
		whenOpen: failClosed,
	});
	return { fetchQuote, calling };
}

/** A quote call that settles only when the test replies. */
interface RepliedQuote extends InFlightQuote {
	/** Settles the call's reply */
	readonly reply: PromiseWithResolvers<number>;
	/** The items whose calls reached the dependency */
	readonly repairs: readonly string[];
}

/**
 * A quote call behind `breaker` whose repair ignores the call's signal and
 * waits on a reply the test sends.
 */
function quoteCallThatIgnoresCancellation({
	breaker,
	panics,
}: {
	readonly breaker: Breaker;
	readonly panics: PanicBoundary;
}): RepliedQuote {
	const { promise: calling, resolve: called } = Promise.withResolvers<void>();
	const reply = Promise.withResolvers<number>();
	const repairs: string[] = [];
	const fetchQuote = breaker.guard({
		recovery: fromPromise<QuoteRequest, number>({
			repair: ({ sku }) => {
				repairs.push(sku);
				called();
				return reply.promise;
			},
			panics,
		}),
		whenOpen: failClosed,
	});
	return { fetchQuote, calling, reply, repairs };
}

/** A quote call with a cached fallback, and what it saw. */
interface FallbackQuote {
	/** The guarded quote call */
	readonly quote: CachedQuote;
	/** Settles the reply to every call that reaches the dependency */
	readonly reply: PromiseWithResolvers<number>;
	/** The items whose calls ran as the trial */
	readonly trials: readonly string[];
	/** Why each turned-away call was turned away */
	readonly reasons: readonly Turnaway["reason"][];
	/** Resolves once `turnaways` calls have been turned away */
	readonly turnedAway: Promise<void>;
}

/**
 * A quote call behind `breaker` whose repair waits on a reply the test sends,
 * and which answers a turned-away call with {@linkcode CACHED_PRICE}.
 */
function quoteCallWithCachedFallback({
	breaker,
	panics,
	turnaways,
}: {
	readonly breaker: Breaker;
	readonly panics: PanicBoundary;
	readonly turnaways: number;
}): FallbackQuote {
	const reply = Promise.withResolvers<number>();
	const { promise: turnedAway, resolve: allTurnedAway } =
		Promise.withResolvers<void>();
	const trials: string[] = [];
	const reasons: Turnaway["reason"][] = [];
	const quote = breaker.guard({
		recovery: fromPromise({
			repair: (sku: string) => {
				trials.push(sku);
				return reply.promise;
			},
			panics,
		}),
		whenOpen: ({ reason }) => {
			reasons.push(reason);
			if (reasons.length === turnaways) allTurnedAway();
			return FailedOpen(CACHED_PRICE);
		},
	});
	return { quote, reply, trials, reasons, turnedAway };
}

/**
 * A job that prices one item through the shared guarded call, then gives up
 * with the signal's reason if the run was cancelled meanwhile, so it ends
 * `Cancelled` rather than with a result nobody waits for.
 */
function quoteJob({
	sku,
	seen,
}: {
	readonly sku: string;
	readonly seen: Seen[];
}) {
	const { job } = defineJobs((_meta: QuoteMeta) => ({}));
	return job({
		name: `quote ${sku}`,
		run: async (r) => {
			const outcome = await r.meta.fetchQuote
				.run({ sku, signal: r.signal })
				.wait();
			// {}
			seen.push(outcome);

			// A repair may ignore the signal, so its result can outlive the run.
			r.signal.throwIfAborted();
			return outcome.unwrap().unwrap();
		},
	});
}

/** A family of one job per item, each pricing its item through `quote`. */
function oneQuoteJobPerSku({
	skus,
	quote,
}: {
	readonly skus: readonly string[];
	readonly quote: CachedQuote;
}): Roots<undefined> {
	const { job, family } = defineJobs(() => ({}));
	const quoteOf = family({
		key: (sku: string) => sku,
		define: (sku) => {
			return job({ name: `quote ${sku}`, run: () => quote.run(sku).wait() });
		},
	});
	return Object.fromEntries(skus.map((sku) => [sku, quoteOf(sku)]));
}

Deno.test("an app ending during a guarded call trips the breaker, since the cancelled call counts as a failure", async () => {
	// Given: a breaker one failure from tripping
	/** Failures in a row that trip the breaker. */
	const TRIP_THRESHOLD = 3;

	const { panics, reported } = recordingPanicRuntime();
	const { clock } = fakeClock();
	const breaker = await breakerOneFailureFromTripping({
		threshold: TRIP_THRESHOLD,
		panics,
		clock,
	});

	// Given: a guarded quote call that waits until it is cancelled
	const { fetchQuote, calling } = quoteCallThatWaitsUntilCancelled({
		breaker,
		panics,
	});

	// Given: an app lifetime, and a job pricing one item
	const app = new Lifetime<undefined, AppCause>({ value: undefined, panics });
	const seen: Seen[] = [];
	const quote = quoteJob({ sku: SKU, seen });

	// When: the run starts under the app's ending signal
	const running = runJobs({
		jobs: { quote },
		meta: { fetchQuote },
		signal: app.ending.toAbortSignal(),
	});

	// When: the app ends while the guarded call is in flight
	await calling;
	const ended = await app.end(SHUTDOWN).wait();
	const report = (await running).unwrap();

	// Then: the job ends Cancelled
	assertEquals(
		report.outcomes.quote,
		Cancelled(),
		"the job should end Cancelled when the app ends during its call",
	);

	// Then: the guarded call failed with the shutdown's reason
	assertEquals(
		seen,
		[Ok(result.Err(Failed(SHUTDOWN)))],
		"the guarded call should fail with the app's cause as its error",
	);

	// Then: the cancellation counted as the failure that trips the breaker
	// Pinned: no signal reaches a guard, so the breaker can't tell a shutdown
	// from a dependency failure; whether it should is open (#156).
	assertEquals(
		breaker.state(),
		Open(clock()),
		"the breaker currently opens on a call cancelled by the app ending",
	);

	assert(ended.isOk(), "the app's teardown should succeed");

	assertEquals(reported, [], "nothing should panic on the way");
});

Deno.test("a trial whose repair ignores the signal holds the half-open slot past the app's end, until it settles", async () => {
	// Given: a tripped breaker past its cooldown
	const { panics, reported } = recordingPanicRuntime();
	const { clock, advance } = fakeClock();
	const breaker = await trippedBreakerPastCooldown({ panics, clock, advance });

	// Given: a guarded quote call that ignores cancellation and waits on a reply
	/** The price the dependency finally replies with. */
	const PRICE = 42;

	const { fetchQuote, calling, reply, repairs } =
		quoteCallThatIgnoresCancellation({ breaker, panics });

	// Given: an app lifetime, and a job pricing one item
	const app = new Lifetime<undefined, AppCause>({ value: undefined, panics });
	const seen: Seen[] = [];
	const quote = quoteJob({ sku: SKU, seen });

	// When: the run starts under the app's ending signal
	const running = runJobs({
		jobs: { quote },
		meta: { fetchQuote },
		signal: app.ending.toAbortSignal(),
	});

	// When: the app ends while the trial is in flight
	await calling;
	const ended = await app.end(SHUTDOWN).wait();
	const whileEnded = breaker.state();

	// When: another call is made meanwhile
	const another = await fetchQuote
		.run({ sku: SKU, signal: app.ending.toAbortSignal() })
		.wait();
	// {}

	// Then: the breaker still holds the trial's slot
	assertEquals(
		whileEnded,
		HalfOpen(1),
		"the trial should keep its slot after the app ends, since its repair ignores the signal",
	);

	// Then: the other call is turned away without running
	assertEquals(
		another,
		Ok(result.Err(Blocked({ state: HalfOpen(1), reason: "trial in flight" }))),
		"a call while the trial is in flight should be turned away",
	);

	// When: the dependency finally replies
	reply.resolve(PRICE);
	const report = (await running).unwrap();

	// Then: the trial's success closed the breaker
	assert(
		breaker.isClosed(),
		"the trial's late success should close the breaker",
	);

	assertEquals(
		seen,
		[Ok(result.Ok(PRICE))],
		"the guarded call should settle with the late reply",
	);

	// Then: the job, cancelled meanwhile, ends Cancelled with the result unused
	assertEquals(
		report.outcomes.quote,
		Cancelled(),
		"the job should end Cancelled, since the run was cancelled before its call settled",
	);

	assertEquals(
		repairs,
		[SKU],
		"only the trial should have reached the dependency",
	);

	assert(ended.isOk(), "the app's teardown should succeed");

	assertEquals(reported, [], "nothing should panic on the way");
});

Deno.test("parallel family jobs share one half-open breaker: one runs the trial, and its success closes it", async () => {
	// Given: a tripped breaker past its cooldown
	const { panics, reported } = recordingPanicRuntime();
	const { clock, advance } = fakeClock();
	const breaker = await trippedBreakerPastCooldown({ panics, clock, advance });

	// Given: a guarded quote call with a cached fallback, awaiting a reply
	/** The price the dependency replies to the trial with. */
	const LIVE_PRICE = 42;

	const { quote, reply, trials, reasons, turnedAway } =
		quoteCallWithCachedFallback({
			breaker,
			panics,
			turnaways: SKUS.length - 1,
		});

	// When: a family of one job per item runs
	const running = runJobs({ jobs: oneQuoteJobPerSku({ skus: SKUS, quote }) });

	// When: every call but the trial is turned away
	await turnedAway;
	const whileTrying = breaker.state();

	// When: the dependency replies to the trial
	reply.resolve(LIVE_PRICE);
	const report = (await running).unwrap();
	const [trial] = trials;

	// Then: exactly one call ran, as the trial
	assertEquals(
		trials.length,
		1,
		"exactly one call should run, as the half-open breaker's trial",
	);

	assertEquals(
		whileTrying,
		HalfOpen(1),
		"the breaker should hold one trial while the others are turned away",
	);

	// Then: the rest were turned away as "trial in flight"
	assertEquals(
		reasons,
		SKUS.slice(1).map(() => "trial in flight"),
		"every other call should be turned away because the trial is in flight",
	);

	// Then: the trial's job got the live price, and the rest the stand-in
	assertEquals(
		report.all,
		new Map(
			SKUS.map((sku): [string, JobEnd<unknown>] => {
				const price = sku === trial ? LIVE_PRICE : CACHED_PRICE;
				return [`quote ${sku}`, Succeeded(Ok(result.Ok(price)))];
			}),
		),
		"the trial's job should get the live price, and every other job the stand-in",
	);

	// Then: the trial's success closed the breaker
	assert(breaker.isClosed(), "the trial's success should close the breaker");

	assertEquals(reported, [], "nothing should panic on the way");
});

Deno.test("parallel family jobs share one half-open breaker: one runs the trial, and its failure reopens it", async () => {
	// Given: a tripped breaker past its cooldown
	const { panics, reported } = recordingPanicRuntime();
	const { clock, advance } = fakeClock();
	const breaker = await trippedBreakerPastCooldown({ panics, clock, advance });

	// Given: a guarded quote call with a cached fallback, awaiting a reply
	/** Why the trial fails: the dependency is still down. */
	const STILL_DOWN = "still down";

	const { quote, reply, trials, reasons, turnedAway } =
		quoteCallWithCachedFallback({
			breaker,
			panics,
			turnaways: SKUS.length - 1,
		});

	// When: a family of one job per item runs
	const running = runJobs({ jobs: oneQuoteJobPerSku({ skus: SKUS, quote }) });

	// When: every call but the trial is turned away
	await turnedAway;

	// When: the trial's call fails
	reply.reject(STILL_DOWN);
	const report = (await running).unwrap();
	const [trial] = trials;

	// Then: exactly one call ran, as the trial
	assertEquals(
		trials.length,
		1,
		"exactly one call should run, as the half-open breaker's trial",
	);

	// Then: the rest were turned away as "trial in flight"
	assertEquals(
		reasons,
		SKUS.slice(1).map(() => "trial in flight"),
		"every other call should be turned away because the trial is in flight",
	);

	// Then: the trial's job got its failure, and the rest the stand-in
	assertEquals(
		report.all,
		new Map(
			SKUS.map((sku): [string, JobEnd<unknown>] => {
				if (sku === trial) {
					return [
						`quote ${sku}`,
						Succeeded(Ok(result.Err(Failed(STILL_DOWN)))),
					];
				}
				return [`quote ${sku}`, Succeeded(Ok(result.Ok(CACHED_PRICE)))];
			}),
		),
		"the trial's job should get its failure, and every other job the stand-in",
	);

	// Then: the trial's failure reopened the breaker at the time now
	assertEquals(
		breaker.state(),
		Open(COOLDOWN_MS),
		"the trial's failure should reopen the breaker, since the time now",
	);

	assertEquals(reported, [], "nothing should panic on the way");
});
