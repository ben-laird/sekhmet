import {
	Blocked,
	Breaker,
	consecutiveFailures,
	cooldown,
	Failed,
	failClosed,
	type GuardError,
	HalfOpen,
	Open,
	type Turnaway,
} from "@sekhmet/breaker";
import { FailedOpen } from "@sekhmet/enum/failure-mode";
import { fail, fromPromise, type Recovery } from "@sekhmet/issue/recovery";
import {
	Cancelled,
	defineJobs,
	type JobEnd,
	runJobs,
	Succeeded,
} from "@sekhmet/job";
import { Lifetime } from "@sekhmet/lifetime";
import { Err, Ok, type Outcome } from "@sekhmet/panic/outcome";
import { assert, assertEquals } from "@std/assert";
import {
	fakeClock,
	recordingPanicRuntime,
	untilAborted,
} from "../support/mod.ts";

/** What the app's lifetime ends with. */
type AppCause = "shutdown";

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

/** What the run shares with every job: the one guarded quote call. */
interface QuoteMeta {
	/** The quote call, behind the breaker every job shares */
	readonly fetchQuote: GuardedQuote;
}

/** What each guarded call settled with, as a job body saw it. */
type Seen = Outcome<number, GuardError<unknown, Turnaway>, unknown>;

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
			r.signal.throwIfAborted();
			return outcome.unwrap();
		},
	});
}

Deno.test("an app ending during a guarded call trips the breaker, since the cancelled call counts as a failure", async () => {
	// Given: a breaker one failure from tripping, shared through meta, whose
	// guarded quote call waits on the call's signal and rejects with its
	// reason; and an app lifetime whose ending is the run's signal
	/** Failures in a row that trip the breaker. */
	const TRIP_THRESHOLD = 3;

	/** The item the job prices. */
	const SKU = "apple";

	/** Why the earlier calls failed. */
	const TIMEOUT = "timeout";

	/** The cause the app ends with while the call is in flight. */
	const SHUTDOWN: AppCause = "shutdown";

	const { panics, reported } = recordingPanicRuntime();
	const { clock } = fakeClock();
	const breaker = new Breaker({
		clock,
		panics,
		trips: consecutiveFailures(TRIP_THRESHOLD),
	});
	const timingOut = breaker.guard({
		recovery: fail<string, string>(TIMEOUT),
		whenOpen: failClosed,
	});
	for (let failures = 1; failures < TRIP_THRESHOLD; failures++) {
		await timingOut.run(SKU).wait();
	}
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
	const app = new Lifetime<undefined, AppCause>({ value: undefined, panics });
	const seen: Seen[] = [];
	const quote = quoteJob({ sku: SKU, seen });

	// When: the run starts, and the app ends while the guarded call is in
	// flight
	const running = runJobs({
		jobs: { quote },
		meta: { fetchQuote },
		signal: app.ending.toAbortSignal(),
	});
	await calling;
	const ended = await app.end(SHUTDOWN).wait();
	const report = (await running).unwrap();

	// Then: the job ends Cancelled, and the guarded call failed with the
	// shutdown's reason
	assertEquals(
		report.outcomes.quote,
		Cancelled(),
		"the job should end Cancelled when the app ends during its call",
	);

	assertEquals(
		seen,
		[Err(Failed(SHUTDOWN))],
		"the guarded call should fail with the app's cause as its error",
	);

	// Then: the cancellation counted as the failure that trips the breaker.
	// Pinned as the current behavior: no signal reaches a Recovery or a
	// guard, so the breaker can't tell a shutdown from a dependency failure,
	// and its decision record doesn't say whether it should (a question for
	// the owner, #156)
	assertEquals(
		breaker.state(),
		Open(clock()),
		"the breaker currently opens on a call cancelled by the app ending",
	);

	assert(ended.isOk(), "the app's teardown should succeed");

	assertEquals(reported, [], "nothing should panic on the way");
});

Deno.test("a trial whose repair ignores the signal holds the half-open slot past the app's end, until it settles", async () => {
	// Given: a tripped breaker past its cooldown, shared through meta, whose
	// guarded quote call ignores the call's signal and waits on a reply the
	// test sends; and an app lifetime whose ending is the run's signal
	/** How long the breaker stays open before it lets a trial through. */
	const COOLDOWN_MS = 1_000;

	/** The item the job prices. */
	const SKU = "apple";

	/** Why the call that tripped the breaker failed. */
	const TIMEOUT = "timeout";

	/** The cause the app ends with while the trial is in flight. */
	const SHUTDOWN: AppCause = "shutdown";

	/** The price the dependency finally replies with. */
	const PRICE = 42;

	const { panics, reported } = recordingPanicRuntime();
	const { clock, advance } = fakeClock();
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
	const app = new Lifetime<undefined, AppCause>({ value: undefined, panics });
	const seen: Seen[] = [];
	const quote = quoteJob({ sku: SKU, seen });

	// When: the run starts, the app ends while the trial is in flight, and
	// another call is made meanwhile
	const running = runJobs({
		jobs: { quote },
		meta: { fetchQuote },
		signal: app.ending.toAbortSignal(),
	});
	await calling;
	const ended = await app.end(SHUTDOWN).wait();
	const whileEnded = breaker.state();
	const another = await fetchQuote
		.run({ sku: SKU, signal: app.ending.toAbortSignal() })
		.wait();
	// {}

	// Then: the breaker still holds the trial's slot, and turns the other
	// call away without running it
	assertEquals(
		whileEnded,
		HalfOpen(1),
		"the trial should keep its slot after the app ends, since its repair ignores the signal",
	);

	assertEquals(
		another,
		Err(Blocked({ state: HalfOpen(1), reason: "trial in flight" })),
		"a call while the trial is in flight should be turned away",
	);

	// When: the dependency finally replies
	reply.resolve(PRICE);
	const report = (await running).unwrap();

	// Then: the trial's success closed the breaker, though the job, cancelled
	// meanwhile, ends Cancelled with the result unused
	assert(
		breaker.isClosed(),
		"the trial's late success should close the breaker",
	);

	assertEquals(
		seen,
		[Ok(PRICE)],
		"the guarded call should settle with the late reply",
	);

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
	// Given: a tripped breaker past its cooldown, whose guarded quote call
	// waits on a reply the test sends and answers a turned-away call with a
	// cached price; and a family of one job per item calling it
	/** How long the breaker stays open before it lets a trial through. */
	const COOLDOWN_MS = 1_000;

	/** The items the family prices in parallel, one job each. */
	const SKUS = ["apple", "pear", "plum", "fig"];

	/** Why the call that tripped the breaker failed. */
	const TIMEOUT = "timeout";

	/** The price the dependency replies to the trial with. */
	const LIVE_PRICE = 42;

	/** The stand-in a turned-away call is answered with. */
	const CACHED_PRICE = 40;

	const { panics, reported } = recordingPanicRuntime();
	const { clock, advance } = fakeClock();
	const breaker = new Breaker({
		clock,
		panics,
		trips: consecutiveFailures(1),
		probes: cooldown(COOLDOWN_MS),
	});
	await breaker
		.guard({ recovery: fail<string, string>(TIMEOUT), whenOpen: failClosed })
		.run(SKUS.join())
		.wait();
	// {}
	advance(COOLDOWN_MS);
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
			if (reasons.length === SKUS.length - 1) allTurnedAway();
			return FailedOpen(CACHED_PRICE);
		},
	});
	const { job, family } = defineJobs(() => ({}));
	const quoteOf = family({
		key: (sku: string) => sku,
		define: (sku) => {
			return job({ name: `quote ${sku}`, run: () => quote.run(sku).wait() });
		},
	});
	// {}

	// When: the family runs, every call but the trial is turned away, and the
	// dependency replies to the trial
	const running = runJobs({
		jobs: Object.fromEntries(SKUS.map((sku) => [sku, quoteOf(sku)])),
	});
	await turnedAway;
	const whileTrying = breaker.state();
	reply.resolve(LIVE_PRICE);
	const report = (await running).unwrap();
	const [trial] = trials;

	// Then: exactly one call ran, as the trial, while the rest were turned
	// away as "trial in flight" and answered with the stand-in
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

	assertEquals(
		reasons,
		SKUS.slice(1).map(() => "trial in flight"),
		"every other call should be turned away because the trial is in flight",
	);

	assertEquals(
		report.all,
		new Map(
			SKUS.map((sku): [string, JobEnd<unknown>] => {
				const price = sku === trial ? LIVE_PRICE : CACHED_PRICE;
				return [`quote ${sku}`, Succeeded(Ok(price))];
			}),
		),
		"the trial's job should get the live price, and every other job the stand-in",
	);

	// Then: the trial's success closed the breaker
	assert(breaker.isClosed(), "the trial's success should close the breaker");

	assertEquals(reported, [], "nothing should panic on the way");
});

Deno.test("parallel family jobs share one half-open breaker: one runs the trial, and its failure reopens it", async () => {
	// Given: a tripped breaker past its cooldown, whose guarded quote call
	// waits on a reply the test sends and answers a turned-away call with a
	// cached price; and a family of one job per item calling it
	/** How long the breaker stays open before it lets a trial through. */
	const COOLDOWN_MS = 1_000;

	/** The items the family prices in parallel, one job each. */
	const SKUS = ["apple", "pear", "plum", "fig"];

	/** Why the call that tripped the breaker failed. */
	const TIMEOUT = "timeout";

	/** Why the trial fails: the dependency is still down. */
	const STILL_DOWN = "still down";

	/** The stand-in a turned-away call is answered with. */
	const CACHED_PRICE = 40;

	const { panics, reported } = recordingPanicRuntime();
	const { clock, advance } = fakeClock();
	const breaker = new Breaker({
		clock,
		panics,
		trips: consecutiveFailures(1),
		probes: cooldown(COOLDOWN_MS),
	});
	await breaker
		.guard({ recovery: fail<string, string>(TIMEOUT), whenOpen: failClosed })
		.run(SKUS.join())
		.wait();
	// {}
	advance(COOLDOWN_MS);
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
			if (reasons.length === SKUS.length - 1) allTurnedAway();
			return FailedOpen(CACHED_PRICE);
		},
	});
	const { job, family } = defineJobs(() => ({}));
	const quoteOf = family({
		key: (sku: string) => sku,
		define: (sku) => {
			return job({ name: `quote ${sku}`, run: () => quote.run(sku).wait() });
		},
	});
	// {}

	// When: the family runs, every call but the trial is turned away, and the
	// trial's call fails
	const running = runJobs({
		jobs: Object.fromEntries(SKUS.map((sku) => [sku, quoteOf(sku)])),
	});
	await turnedAway;
	reply.reject(STILL_DOWN);
	const report = (await running).unwrap();
	const [trial] = trials;

	// Then: exactly one call ran, as the trial, and failed; the rest were
	// turned away as "trial in flight" and answered with the stand-in
	assertEquals(
		trials.length,
		1,
		"exactly one call should run, as the half-open breaker's trial",
	);

	assertEquals(
		reasons,
		SKUS.slice(1).map(() => "trial in flight"),
		"every other call should be turned away because the trial is in flight",
	);

	assertEquals(
		report.all,
		new Map(
			SKUS.map((sku): [string, JobEnd<unknown>] => {
				if (sku === trial) {
					return [`quote ${sku}`, Succeeded(Err(Failed(STILL_DOWN)))];
				}
				return [`quote ${sku}`, Succeeded(Ok(CACHED_PRICE))];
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
