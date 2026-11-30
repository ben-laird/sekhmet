/**
 * A panic is reported once, however many boundaries it crosses. A config load
 * attempts a missing-file issue (`@sekhmet/issue`) with a remote fetch that
 * a breaker guards (`@sekhmet/breaker`) and a schema parses
 * (`@sekhmet/schema`), and its refinement breaks an invariant
 * (`@sekhmet/workflow`). The panic runtime (`@sekhmet/panic`) reports it
 * once per runtime, and the attempt settles `Panicked`. Two more scenarios
 * pin today's gaps: a thrown string, and a panic in a job body
 * (`@sekhmet/job`), which `runJobs` catches with no runtime to report it.
 */
import {
	Breaker,
	Closed,
	consecutiveFailures,
	cooldown,
	failClosed,
} from "@sekhmet/breaker";
import * as guardError from "@sekhmet/breaker/guard-error";
import { Failed } from "@sekhmet/issue/attempt";
import { issue } from "@sekhmet/issue/issue";
import { fromPromise } from "@sekhmet/issue/recovery";
import {
	always,
	Cancelled,
	defineJobs,
	type JobEnd,
	runJobs,
} from "@sekhmet/job";
import * as jobEnd from "@sekhmet/job/end";
import { Panic, type PanicRuntime } from "@sekhmet/panic";
import { object } from "@sekhmet/schema/composites";
import { string } from "@sekhmet/schema/primitives";
import { invariant, isInvariantPanic } from "@sekhmet/workflow/invariant";
import { assert, assertEquals, assertStrictEquals } from "@std/assert";
import {
	fakeClock,
	recordingPanicRuntime,
	untilAborted,
} from "../support/mod.ts";

/** The app's config, as the remote config service returns it. */
interface Config {
	/** The region the app serves from */
	readonly region: string;
}

/** The runtimes a config load runs under: one each for schema and the rest. */
interface LoadRuntimes {
	/** The runtime the config schema parses under */
	readonly schema: PanicRuntime;
	/** The runtime the issue's recovery and the breaker run under */
	readonly app: PanicRuntime;
}

/** Where the local config should have been, the missing issue's value. */
const CONFIG_PATH = "app.json";

/** The config the remote service serves for {@linkcode CONFIG_PATH}. */
const REMOTE_CONFIG: Config = { region: "eu-west" };

/** Failures in a row that open the breaker: more than one load makes. */
const TRIP_AFTER = 3;

/** How long the breaker stays open before a trial, in milliseconds. */
const COOLDOWN_MS = 1_000;

/** What {@linkcode unloadedRateLimits} throws: a foreign throw, not a `Panic`. */
const THROWN = "rate-limit table not loaded";

/** A breaker that one failure leaves closed. */
const ONE_FAILURE = Closed({ failures: 1, era: 0 });

/**
 * A region schema whose filter asks `refine`, so a test decides how the
 * refinement fails.
 */
function servedRegion(refine: (region: string) => boolean) {
	return string().filter({
		predicate: (region): region is string => refine(region),
		error: (region) => `${region} is not served`,
	});
}

/**
 * The missing local config as an issue, and a breaker-guarded recovery that
 * fetches the remote config and parses it with {@linkcode servedRegion}. The
 * fetch is a resolved promise, so no real I/O runs.
 */
function missingConfigWithRemoteFetch({
	runtimes,
	refine,
}: {
	readonly runtimes: LoadRuntimes;
	readonly refine: (region: string) => boolean;
}) {
	const { clock } = fakeClock();
	const breaker = new Breaker({
		clock,
		panics: runtimes.app,
		trips: consecutiveFailures(TRIP_AFTER),
		probes: cooldown(COOLDOWN_MS),
	});
	const configSchema = object({ shape: { region: servedRegion(refine) } });
	const fetchRemote = fromPromise({
		repair: async (_path: string): Promise<Config> => {
			const fetched = await Promise.resolve(REMOTE_CONFIG);
			const parsed = await configSchema
				.parse({ input: fetched, panics: runtimes.schema })
				.wait();
			// {}

			return parsed.unwrap();
		},
		panics: runtimes.app,
	});
	const missing = issue<string, Config>({
		value: CONFIG_PATH,
		code: "config/Missing",
		message: `\`${CONFIG_PATH}\` does not exist.`,
	});

	return {
		breaker,
		missing,
		guardedFetch: breaker.guard({
			recovery: fetchRemote,
			whenOpen: failClosed,
		}),
	};
}

/**
 * A refinement whose rate-limit table is missing the region it is asked
 * about, so its invariant breaks: a bug, not a validation failure.
 */
function brokenRateLimits(region: string): boolean {
	const limits = new Map<string, number>([["us-east", 100]]);
	const limit = limits.get(region);
	invariant(limit !== undefined, {
		expectedBehavior: "every region the config names should have a rate limit",
	});

	return limit > 0;
}

/** A refinement that throws {@linkcode THROWN}, a string, not a `Panic`. */
function unloadedRateLimits(_region: string): never {
	throw THROWN;
}

Deno.test("an invariant broken in a schema refinement, under a guarded issue repair, is reported once and settles Panicked", async () => {
	// Given: one recording runtime for every package
	const { panics, reported } = recordingPanicRuntime();

	// Given: a missing config, repaired by a guarded fetch whose refinement
	// breaks an invariant
	const { breaker, missing, guardedFetch } = missingConfigWithRemoteFetch({
		runtimes: { schema: panics, app: panics },
		refine: brokenRateLimits,
	});

	// When: the issue is attempted with the guarded fetch
	const ended = await missing.attempt(guardedFetch).wait();

	// Then: the hook ran once, with the invariant's panic
	assertEquals(
		reported.length,
		1,
		"one panic should be reported once, however many boundaries it crosses",
	);

	const [payload] = reported;

	assert(
		isInvariantPanic(payload),
		"the reported payload should be the invariant's panic",
	);

	// Then: the attempt settled Panicked with that same payload
	assert(ended.isPanicked(), "the attempt should settle Panicked");

	assertStrictEquals(
		ended.panicked().unwrap(),
		payload,
		"the attempt should settle Panicked with the payload the hook saw",
	);

	// Then: the breaker counted the panic as a failure
	assertEquals(
		breaker.state(),
		ONE_FAILURE,
		"the breaker should count a panicking call as one failure",
	);

	// Then: the issue is still unhandled
	assert(missing.isUnhandled(), "a panic should leave the issue unhandled");
});

Deno.test("a panic that crosses two runtimes is reported once by each", async () => {
	// Given: one recording runtime for the schema
	const schema = recordingPanicRuntime();

	// Given: another for the issue's recovery and the breaker
	const app = recordingPanicRuntime();

	// Given: a missing config, repaired by a guarded fetch whose refinement
	// breaks an invariant
	const { missing, guardedFetch } = missingConfigWithRemoteFetch({
		runtimes: { schema: schema.panics, app: app.panics },
		refine: brokenRateLimits,
	});

	// When: the issue is attempted with the guarded fetch
	const ended = await missing.attempt(guardedFetch).wait();

	// Then: the schema's runtime reported the invariant's panic once
	assertEquals(
		schema.reported.length,
		1,
		"the schema's runtime should report the panic once",
	);

	const [payload] = schema.reported;

	assert(
		isInvariantPanic(payload),
		"the schema's runtime should report the invariant's panic",
	);

	// Then: the app's runtime reported the same payload once
	assertEquals(
		app.reported,
		[payload],
		"the app's runtime should report the same panic once too",
	);

	// Then: the attempt settled Panicked with that payload
	assertStrictEquals(
		ended.panicked().unwrap(),
		payload,
		"the attempt should settle Panicked with the reported payload",
	);
});

Deno.test("a string thrown in a schema refinement is reported once, then fails the repair as an expected error", async () => {
	// Pins today's behavior: `fromPromise` takes a rejection that is no `Panic`
	// for an expected failure. #164 wraps it at the boundary (the next test).

	// Given: one recording runtime
	const { panics, reported } = recordingPanicRuntime();

	// Given: a missing config, repaired by a guarded fetch whose refinement
	// throws a string
	const { breaker, missing, guardedFetch } = missingConfigWithRemoteFetch({
		runtimes: { schema: panics, app: panics },
		refine: unloadedRateLimits,
	});

	// When: the issue is attempted with the guarded fetch
	const ended = await missing.attempt(guardedFetch).wait();

	// Then: the schema's boundary reported the string once
	assertEquals(
		reported,
		[THROWN],
		"today the string should be reported once, by the schema's boundary",
	);

	// Then: the repair failed with the string as an ordinary error, not a panic
	assertEquals(
		ended,
		Failed(guardError.Failed(THROWN)),
		"today the guard should fail the attempt with the string as the recovery's own error",
	);

	// Then: the breaker counted one failure, and the issue is still unhandled
	assertEquals(
		breaker.state(),
		ONE_FAILURE,
		"the breaker should count the failed repair as one failure",
	);

	assert(
		missing.isUnhandled(),
		"a failed repair should leave the issue unhandled",
	);
});

Deno.test({
	name: "a string thrown in a schema refinement is wrapped in a Panic, reported once and settles Panicked (ignored until #164)",
	ignore: true,
	fn: async () => {
		// Given: one recording runtime
		const { panics, reported } = recordingPanicRuntime();

		// Given: a missing config, repaired by a guarded fetch whose refinement
		// throws a string
		const { breaker, missing, guardedFetch } = missingConfigWithRemoteFetch({
			runtimes: { schema: panics, app: panics },
			refine: unloadedRateLimits,
		});

		// When: the issue is attempted with the guarded fetch
		const ended = await missing.attempt(guardedFetch).wait();

		// Then: the boundary reported one Panic wrapping the string
		assertEquals(
			reported.length,
			1,
			"the foreign throw should be reported once, as its wrapper",
		);

		const [payload] = reported;

		assert(
			payload instanceof Panic,
			"the boundary should wrap a foreign throw in a Panic",
		);

		assertStrictEquals(
			payload.cause,
			THROWN,
			"the wrapper's cause should be the thrown string",
		);

		// Then: the attempt settled Panicked with that same wrapper
		assertStrictEquals(
			ended.panicked().unwrap(),
			payload,
			"the attempt should settle Panicked with the reported wrapper",
		);

		// Then: the breaker counted the panic as one failure
		assertEquals(
			breaker.state(),
			ONE_FAILURE,
			"the breaker should count the panicking call as one failure",
		);
	},
});

// A job body's throw ends it `Failed` (docs/decisions/job.md, "Outcomes are
// values"), unreported, against #114's rule 3; this test pins it until that's
// decided.
Deno.test("an invariant broken in a job body ends it Failed with the panic, unreported, and failFast cancels its sibling", async () => {
	// Given: a job serving until its signal aborts
	const { promise: serving, resolve: started } = Promise.withResolvers<void>();
	const { job } = defineJobs(() => ({}));
	const serve = job({
		name: "serve",
		run: (r) => {
			started();
			return untilAborted(r.signal);
		},
	});

	// Given: a health check that breaks an invariant once the server is up
	const check = job({
		name: "check",
		run: async (): Promise<void> => {
			await serving;
			invariant(false, {
				expectedBehavior: "the health check should only run on a ready server",
			});
		},
	});

	// Given: an always() job that records the check's end
	const seen: JobEnd<unknown>[] = [];
	const notify = job({
		name: "notify",
		plan: (p) => ({ check: p.needs(check) }),
		runIf: always(),
		run: (_r, { check }) => void seen.push(check),
	});

	// When: the run fails fast
	// `runJobs` takes no panic runtime, so no hook can see the check's panic.
	const report = (
		await runJobs({ jobs: { serve, check, notify }, failFast: true })
	).unwrap();

	// Then: the check ended Failed, not Panicked, with the invariant's panic
	const payload = report.outcomes.check.failed().unwrap();

	assert(
		isInvariantPanic(payload),
		"today the check should end Failed with the invariant's panic",
	);

	// Then: failFast cancelled the serving sibling
	assertEquals(
		report.outcomes.serve,
		Cancelled(),
		"failFast should cancel the sibling still serving",
	);

	// Then: the always() job saw the check's Failed, with the same payload
	assertEquals(seen.length, 1, "the always() job should run once");

	assertStrictEquals(
		seen[0]?.failed().unwrap(),
		payload,
		"the always() job should see the check's Failed with the same panic",
	);

	// Then: the run did not pass
	assert(!report.passed, "a run with a failed job should not pass");
});

// Like the test above, this pins a job body's throw ending it `Failed`
// until #114's rule 3 is decided.
Deno.test("a job body that unwraps a Panicked parse ends Failed with the panic, reported once by the schema's runtime", async () => {
	// Given: a recording runtime
	const { panics, reported } = recordingPanicRuntime();

	// Given: a job that parses a region with a broken refinement and unwraps
	// the outcome
	/** The region the job parses, which the refinement has no limit for. */
	const REGION = "eu-west";

	const regionSchema = servedRegion(brokenRateLimits);
	const { job } = defineJobs(() => ({}));
	const parse = job({
		name: "parse",
		run: async (): Promise<string> => {
			const parsed = await regionSchema.parse({ input: REGION, panics }).wait();
			return parsed.unwrap();
		},
	});

	// When: the run runs the job
	const report = (await runJobs({ jobs: { parse } })).unwrap();

	// Then: the schema's boundary reported the invariant's panic once
	assertEquals(
		reported.length,
		1,
		"the schema's runtime should report the refinement's panic once",
	);

	const [payload] = reported;

	assert(
		isInvariantPanic(payload),
		"the reported payload should be the invariant's panic",
	);

	// Then: the job ended Failed, not Panicked, with that same payload
	assertEquals(
		report.outcomes.parse,
		jobEnd.Failed(payload),
		"today the job should end Failed with the unwrapped panic",
	);

	assertStrictEquals(
		report.outcomes.parse.failed().unwrap(),
		payload,
		"the job's Failed should hold the same payload the hook saw",
	);
});
