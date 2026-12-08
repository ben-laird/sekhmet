/**
 * A deploy pipeline stopped from outside, mid-flight. Two deploys run as
 * `@sekhmet/job` jobs: each takes a registry connection, a
 * `@sekhmet/lifetime` resource adopted into the app, then pushes through a
 * `@sekhmet/breaker`-guarded recovery. A
 * `@sekhmet/dispatch` controller stands in for SIGINT and ends the app
 * while one deploy is the breaker's half-open trial and the other is still
 * connecting. The app waits for its jobs, so their cleanups still see the
 * connection pool; the late connection is released the moment it arrives;
 * and the `@sekhmet/panic` hook stays quiet.
 *
 * @module
 */

import {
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
import { DispatchController } from "@sekhmet/dispatch";
import { None, type Option, Some } from "@sekhmet/enum/option";
import { Err, Ok, type Result } from "@sekhmet/enum/result";
import { Cancelled, defineJobs, type Job, runJobs } from "@sekhmet/job";
import { type Adoption, Lifetime, Resource } from "@sekhmet/lifetime";
import { Adopted, ParentEnded } from "@sekhmet/lifetime/adoption";
import type { PanicBoundary } from "@sekhmet/panic";
import * as outcome from "@sekhmet/panic/outcome";
import { assertEquals, assertFalse } from "@std/assert";
import {
	fakeClock,
	recordingPanicRuntime,
	untilAborted,
} from "../support/mod.ts";

/** What the app's lifetime ends with. */
type AppCause = "sigint";

/** The cause SIGINT ends the app with. */
const SIGINT: AppCause = "sigint";

/** The service whose deploy is the breaker's half-open trial. */
const API = "api";

/** The service whose deploy is still connecting when SIGINT arrives. */
const WEB = "web";

/** The value the app's connection pool holds. */
const POOL = "registry pool";

/** How long a tripped breaker stays open before it lets a trial through. */
const COOLDOWN_MS = 30_000;

/** Why the push that tripped the breaker failed. */
const UNAVAILABLE = "registry unavailable";

/** A registry connection, as the connection resource acquires it. */
interface Connection {
	/** The service it pushes for */
	readonly service: string;
}

/** A push to the registry: the service, and the signal that cancels it. */
interface PushRequest {
	/** The service whose image is pushed */
	readonly service: string;
	/** Aborts when the deploy is cancelled */
	readonly signal: AbortSignal;
}

/** The image digest a successful push answers with. */
type Digest = string;

/** The guarded push, as the deploy jobs see it through `meta`. */
type GuardedPush = Recovery<PushRequest, Digest, GuardError<unknown, Turnaway>>;

/** What a guarded push settled with, as a deploy saw it. */
type Pushed = outcome.Outcome<Result<Digest, GuardError<unknown, Turnaway>>>;

/** What the run shares with every deploy. */
interface DeployMeta {
	/** The app, which owns each deploy's connection */
	readonly app: Lifetime<undefined, AppCause>;
	/** The app's connection pool, which a deploy's cleanup returns to */
	readonly pool: Lifetime<string, AppCause>;
	/** Where a deploy takes its registry connection from */
	readonly connections: Resource<string, Connection, AppCause>;
	/** The registry push, behind the breaker every deploy shares */
	readonly push: GuardedPush;
	/** The boundary a connection's init runs under */
	readonly panics: PanicBoundary;
}

/** What a deploy's cleanup found when it ran. */
interface CleanupView {
	/** Why the deploy's run was cancelled */
	readonly reason: unknown;
	/** The pool's value, `Some` while the pool is still open */
	readonly pool: Option<string>;
}

/** What the deploys did, recorded per service. */
interface Observed {
	/** What adopting each deploy's connection into the app answered */
	readonly adoptions: Record<string, Adoption>;
	/** What each deploy's cleanup found */
	readonly cleanups: Record<string, CleanupView>;
	/** What each push settled with, in order */
	readonly pushes: Pushed[];
}

/**
 * A breaker for the registry, tripped by one failed push, with the clock
 * moved past its cooldown, so the next push it admits is the half-open
 * trial.
 */
async function registryBreakerReadyForTrial({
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
		.guard({
			recovery: fail<string, string>(UNAVAILABLE),
			whenOpen: failClosed,
		})
		.run(API)
		.wait();
	// {}
	advance(COOLDOWN_MS);
	return breaker;
}

/** A guarded registry push, and a promise that resolves once one is sent. */
interface InFlightPush {
	/** The guarded push */
	readonly push: GuardedPush;
	/** Resolves once a push reaches the registry */
	readonly pushing: Promise<void>;
}

/**
 * A registry push behind `breaker` that waits on the push's signal and
 * rejects with its reason, as a well-behaved registry client does.
 */
function registryPushThatWaitsUntilCancelled({
	breaker,
	panics,
}: {
	readonly breaker: Breaker;
	readonly panics: PanicBoundary;
}): InFlightPush {
	const { promise: pushing, resolve: sent } = Promise.withResolvers<void>();
	const push = breaker.guard({
		recovery: fromPromise<PushRequest, Digest>({
			repair: ({ signal }) => {
				sent();
				return untilAborted(signal);
			},
			panics,
		}),
		whenOpen: failClosed,
	});
	return { push, pushing };
}

/** A connection resource with one slow service, and hooks to drive it. */
interface ConnectionsWithOneSlow {
	/** The resource, whose deinit logs each connection it closes and why */
	readonly connections: Resource<string, Connection, AppCause>;
	/** Settles once the slow service has started connecting */
	readonly slowConnecting: Promise<void>;
	/** Lets the slow service's pending connection finish */
	readonly finishSlow: () => void;
}

/**
 * A registry connection resource that connects at once, except for `slow`,
 * whose init waits until the test calls `finishSlow`. Its deinit logs
 * `close <service>: <cause>`.
 */
function connectionsWithOneSlow({
	slow,
	closed,
}: {
	readonly slow: string;
	readonly closed: string[];
}): ConnectionsWithOneSlow {
	const { promise: slowConnecting, resolve: startSlow } =
		Promise.withResolvers<void>();
	const { promise: slowReady, resolve: finishSlow } =
		Promise.withResolvers<void>();
	const connections = new Resource<string, Connection, AppCause>({
		init: (service) => {
			if (service !== slow) return { service };
			startSlow();
			return slowReady.then(() => ({ service }));
		},
		deinit: ({ service }, cause) => {
			closed.push(`close ${service}: ${cause}`);
		},
	});
	return { connections, slowConnecting, finishSlow: () => finishSlow() };
}

/**
 * Gives `app` a connection pool child holding {@link POOL}, whose cleanup
 * logs `close pool: <cause>`.
 */
function connectionPool({
	app,
	closed,
}: {
	readonly app: Lifetime<undefined, AppCause>;
	readonly closed: string[];
}): Lifetime<string, AppCause> {
	const pool = app.child({ value: POOL });
	pool.defer((cause) => void closed.push(`close pool: ${cause}`));
	return pool;
}

/**
 * A job that deploys `service`: it takes a connection and hands it to the
 * app, then pushes the image through the guarded registry, and its cleanup
 * records what it finds. It gives up with its signal's reason once the run
 * is cancelled, so it ends `Cancelled` rather than with work nobody wants.
 */
function deployJob({
	service,
	observed,
}: {
	readonly service: string;
	readonly observed: Observed;
}): Job<Digest, DeployMeta> {
	const { job } = defineJobs((_meta: DeployMeta) => ({}));
	return job({
		name: `deploy ${service}`,
		run: async (r) => {
			r.cleanup.defer(() => {
				observed.cleanups[service] = {
					reason: r.signal.reason,
					pool: r.meta.pool.value(),
				};
			});

			const started = await r.meta.connections
				.start({ input: service, panics: r.meta.panics })
				.wait();
			// {}
			observed.adoptions[service] = r.meta.app.adopt({
				child: started.unwrap(),
			});
			r.signal.throwIfAborted();

			const pushed = await r.meta.push
				.run({ service, signal: r.signal })
				.wait();
			observed.pushes.push(pushed);
			r.signal.throwIfAborted();
			return pushed.unwrap().unwrap();
		},
	});
}

Deno.test("SIGINT mid-deploy cancels every deploy with its cause, waits for their cleanups before closing the pool, and releases a late connection at once", async () => {
	// Given: a registry breaker whose next push is the half-open trial
	const { panics, reported } = recordingPanicRuntime();
	const { clock, advance } = fakeClock();
	const breaker = await registryBreakerReadyForTrial({
		panics,
		clock,
		advance,
	});

	// Given: a registry push that waits until it is cancelled
	const { push, pushing } = registryPushThatWaitsUntilCancelled({
		breaker,
		panics,
	});

	// Given: an app with a connection pool, and connections where web's is slow
	const app = new Lifetime<undefined, AppCause>({ value: undefined, panics });
	const closed: string[] = [];
	const pool = connectionPool({ app, closed });
	const { connections, slowConnecting, finishSlow } = connectionsWithOneSlow({
		slow: WEB,
		closed,
	});

	// Given: SIGINT, as a controller the app ends on
	const sigint = new DispatchController<AppCause>({ panics });
	app.endWhen(sigint.signal);

	// Given: the two deploys running on the app's ending, with the app
	// deferring the run after the pool, so its teardown waits for the run
	const observed: Observed = { adoptions: {}, cleanups: {}, pushes: [] };
	const running = runJobs({
		jobs: {
			api: deployJob({ service: API, observed }),
			web: deployJob({ service: WEB, observed }),
		},
		meta: { app, pool, connections, push, panics },
		signal: app.ending.toAbortSignal(),
	});
	// A cleanup returns void or a promise of it: drop the run's report, keep
	// the wait, so the pool (deferred earlier) closes after the run.
	app.defer(() => running.then(() => {}));

	// When: SIGINT arrives while api's push is the trial and web is connecting
	await pushing;
	await slowConnecting;
	const duringTrial = breaker.state();
	sigint.dispatch(SIGINT);

	// When: web's connection arrives after the app has started ending
	finishSlow();
	const ended = await app.ended.wait();
	const report = (await running).unwrap();

	// Then: api's push was the breaker's one trial when SIGINT arrived
	assertEquals(
		duringTrial,
		HalfOpen(1),
		"api's push should hold the half-open breaker's only trial slot",
	);

	// Then: both deploys ended Cancelled, with SIGINT as their run's reason
	assertEquals(
		report.outcomes.api,
		Cancelled(),
		"the deploy in its trial push should end Cancelled",
	);

	assertEquals(
		report.outcomes.web,
		Cancelled(),
		"the deploy still connecting should end Cancelled",
	);

	// Then: each cleanup ran with SIGINT's cause, while the pool was open
	assertEquals(
		observed.cleanups,
		{
			[API]: { reason: SIGINT, pool: Some(POOL) },
			[WEB]: { reason: SIGINT, pool: Some(POOL) },
		},
		"every deploy's cleanup should see SIGINT's cause and the pool still open",
	);

	// Then: web's late connection found the app ending, and was released at once
	assertEquals(
		observed.adoptions,
		{ [API]: Adopted(), [WEB]: ParentEnded() },
		"api's connection should join the app, and web's late one be refused",
	);

	// Then: api's connection closed first, as the app's newest child, then
	// web's on arrival, and the pool last, once the run settled
	assertEquals(
		closed,
		[
			`close ${API}: ${SIGINT}`,
			`close ${WEB}: ${SIGINT}`,
			`close pool: ${SIGINT}`,
		],
		"the pool should close last, after the run and both connections",
	);

	assertEquals(pool.value(), None(), "the pool should have ended");

	// Then: the trial push failed with SIGINT's cause
	assertEquals(
		observed.pushes,
		[outcome.Ok(Err(Failed(SIGINT)))],
		"the cancelled trial push should fail with SIGINT's cause",
	);

	// Then: the cancelled trial reopened the breaker
	// Pinned: no signal reaches a guard, so a shutdown counts as the
	// registry failing; #189 (with #164) decides it shouldn't.
	assertEquals(
		breaker.state(),
		Open(clock()),
		"the breaker currently reopens on a trial cancelled by SIGINT",
	);

	// Then: the app's teardown succeeded, and nothing panicked
	assertEquals(
		ended,
		Ok(SIGINT),
		"the app's teardown should succeed, with SIGINT's cause",
	);

	assertEquals(reported, [], "nothing should be reported to the panic hook");
});

Deno.test({
	name: "SIGINT during a deploy's half-open trial does not reopen the breaker (ignored until #189)",
	ignore: true,
	fn: async () => {
		// Given: a registry breaker whose next push is the half-open trial
		const { panics, reported } = recordingPanicRuntime();
		const { clock, advance } = fakeClock();
		const breaker = await registryBreakerReadyForTrial({
			panics,
			clock,
			advance,
		});

		// Given: a registry push that waits until it is cancelled
		const { push, pushing } = registryPushThatWaitsUntilCancelled({
			breaker,
			panics,
		});

		// Given: an app with a connection pool, ending on SIGINT
		const app = new Lifetime<undefined, AppCause>({ value: undefined, panics });
		const closed: string[] = [];
		const pool = connectionPool({ app, closed });
		const { connections } = connectionsWithOneSlow({ slow: WEB, closed });
		const sigint = new DispatchController<AppCause>({ panics });
		app.endWhen(sigint.signal);

		// Given: api's deploy running on the app's ending, waited for by the app
		const observed: Observed = { adoptions: {}, cleanups: {}, pushes: [] };
		const running = runJobs({
			jobs: { api: deployJob({ service: API, observed }) },
			meta: { app, pool, connections, push, panics },
			signal: app.ending.toAbortSignal(),
		});
		app.defer(() => running.then(() => {}));

		// When: SIGINT arrives while api's push is the trial
		await pushing;
		sigint.dispatch(SIGINT);
		await app.ended.wait();

		// Then: the shutdown didn't count against the registry
		assertFalse(
			breaker.isOpen(),
			"a trial cancelled by shutdown should not reopen the breaker",
		);

		assertEquals(reported, [], "nothing should be reported to the panic hook");
	},
});
