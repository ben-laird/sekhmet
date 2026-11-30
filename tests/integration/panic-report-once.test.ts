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

/**
 * Loads the app's config after the local file went missing: the missing
 * file is an issue, attempted with a recovery that fetches the remote
 * config and parses it, guarded by a breaker. The schema's refinement is
 * `refine`, so a test decides how it fails; the fetch is a resolved promise,
 * so no real I/O runs.
 */
function loadConfig({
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
	const configSchema = object({
		shape: {
			region: string().filter({
				predicate: (region): region is string => refine(region),
				error: (region) => `${region} is not served`,
			}),
		},
	});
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
	const guarded = breaker.guard({
		recovery: fetchRemote,
		whenOpen: failClosed,
	});
	const missing = issue<string, Config>({
		value: CONFIG_PATH,
		code: "config/Missing",
		message: `\`${CONFIG_PATH}\` does not exist.`,
	});

	return { breaker, missing, attempted: missing.attempt(guarded).wait() };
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

Deno.test("an invariant broken in a schema refinement, under a guarded issue repair, is reported once and settles Panicked", async () => {
	// Given: one recording runtime for every package
	const { panics, reported } = recordingPanicRuntime();

	// When: the config load runs, and the refinement's invariant breaks
	const { breaker, missing, attempted } = loadConfig({
		runtimes: { schema: panics, app: panics },
		refine: brokenRateLimits,
	});
	const ended = await attempted;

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

	// Then: the breaker counted the panic as a failure, and the issue is
	// still unhandled
	assertEquals(
		breaker.state(),
		Closed({ failures: 1, era: 0 }),
		"the breaker should count a panicking call as one failure",
	);

	assert(missing.isUnhandled(), "a panic should leave the issue unhandled");
});

Deno.test("a panic that crosses two runtimes is reported once by each", async () => {
	// Given: one runtime for the schema, and another for the issue's
	// recovery and the breaker
	const schema = recordingPanicRuntime();
	const app = recordingPanicRuntime();

	// When: the config load runs, and the refinement's invariant breaks
	const { attempted } = loadConfig({
		runtimes: { schema: schema.panics, app: app.panics },
		refine: brokenRateLimits,
	});
	const ended = await attempted;

	// Then: each runtime reported the panic once, as the same payload the
	// attempt settled with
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

	assertEquals(
		app.reported,
		[payload],
		"the app's runtime should report the same panic once too",
	);

	assertStrictEquals(
		ended.panicked().unwrap(),
		payload,
		"the attempt should settle Panicked with the reported payload",
	);
});

Deno.test("a string thrown in a schema refinement is reported once, then fails the repair as an expected error", async () => {
	// Pins today's behavior: a primitive payload has no identity, so the
	// repair's rejection with it is no `Panic`, and `fromPromise` takes it for
	// an expected failure. #164 wraps it at the boundary; see the next test.

	// Given: one recording runtime, and a refinement that throws a string
	/** What the refinement throws: a foreign throw, not a `Panic`. */
	const THROWN = "rate-limit table not loaded";

	const { panics, reported } = recordingPanicRuntime();

	// When: the config load runs, and the refinement throws
	const { breaker, missing, attempted } = loadConfig({
		runtimes: { schema: panics, app: panics },
		refine: () => {
			throw THROWN;
		},
	});
	const ended = await attempted;

	// Then: the schema's boundary reported the string once, and the repair
	// failed with it as an ordinary error, not a panic
	assertEquals(
		reported,
		[THROWN],
		"today the string should be reported once, by the schema's boundary",
	);

	assertEquals(
		ended,
		Failed(guardError.Failed(THROWN)),
		"today the guard should fail the attempt with the string as the recovery's own error",
	);

	assertEquals(
		breaker.state(),
		Closed({ failures: 1, era: 0 }),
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
		// Given: one recording runtime, and a refinement that throws a string
		/** What the refinement throws: a foreign throw, not a `Panic`. */
		const THROWN = "rate-limit table not loaded";

		const { panics, reported } = recordingPanicRuntime();

		// When: the config load runs, and the refinement throws
		const { breaker, attempted } = loadConfig({
			runtimes: { schema: panics, app: panics },
			refine: () => {
				throw THROWN;
			},
		});
		const ended = await attempted;

		// Then: the boundary reported one Panic wrapping the string, and the
		// attempt settled Panicked with that same wrapper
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

		assertStrictEquals(
			ended.panicked().unwrap(),
			payload,
			"the attempt should settle Panicked with the reported wrapper",
		);

		assertEquals(
			breaker.state(),
			Closed({ failures: 1, era: 0 }),
			"the breaker should count the panicking call as one failure",
		);
	},
});

// I4: a job body's throw is caught by `runJobs`, which takes no panic
// runtime. The job record (docs/decisions/job.md, "Outcomes are values")
// chose that every throw or rejection from a body ends the job `Failed`,
// before #114's rule 3 ("never catch without reporting"), and the two
// disagree for a panic. These tests pin today's behavior until that's
// decided.

Deno.test("an invariant broken in a job body ends it Failed with the panic, unreported, and failFast cancels its sibling", async () => {
	// Given: a job serving until its signal aborts, a check that breaks an
	// invariant once the server is up, and an always() job that records the
	// check's end; `runJobs` takes no runtime, so no hook can see the panic
	const { promise: serving, resolve: started } = Promise.withResolvers<void>();
	const seen: JobEnd<unknown>[] = [];
	const { job } = defineJobs(() => ({}));
	const serve = job({
		name: "serve",
		run: (r) => {
			started();
			return untilAborted(r.signal);
		},
	});
	const check = job({
		name: "check",
		run: async (): Promise<void> => {
			await serving;
			invariant(false, {
				expectedBehavior: "the health check should only run on a ready server",
			});
		},
	});
	const notify = job({
		name: "notify",
		plan: (p) => ({ check: p.needs(check) }),
		runIf: always(),
		run: (_r, { check }) => void seen.push(check),
	});

	// When: the run fails fast
	const report = (
		await runJobs({ jobs: { serve, check, notify }, failFast: true })
	).unwrap();

	// Then: the check ended Failed (not Panicked) with the invariant's panic,
	// caught with no boundary to report it
	const payload = report.outcomes.check.error().unwrap();

	assert(
		isInvariantPanic(payload),
		"today the check should end Failed with the invariant's panic",
	);

	// Then: failFast cancelled the serving sibling, and the always() job saw
	// the check's Failed, with the same payload
	assertEquals(
		report.outcomes.serve,
		Cancelled(),
		"failFast should cancel the sibling still serving",
	);

	assertEquals(seen.length, 1, "the always() job should run once");

	assertStrictEquals(
		seen[0]?.error().unwrap(),
		payload,
		"the always() job should see the check's Failed with the same panic",
	);

	assert(!report.passed, "a run with a failed job should not pass");
});

Deno.test("a job body that unwraps a Panicked parse ends Failed with the panic, reported once by the schema's runtime", async () => {
	// Given: a recording runtime, a schema whose refinement breaks an
	// invariant, and a job that parses with it and unwraps the outcome
	/** The region the job parses, which the refinement has no limit for. */
	const REGION = "eu-west";

	const { panics, reported } = recordingPanicRuntime();
	const regionSchema = string().filter({
		predicate: (region): region is string => brokenRateLimits(region),
		error: (region) => `${region} is not served`,
	});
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

	// Then: the schema's boundary reported the panic once, and the job ended
	// Failed, not Panicked, with that same payload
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

	assertEquals(
		report.outcomes.parse,
		jobEnd.Failed(payload),
		"today the job should end Failed with the unwrapped panic",
	);

	assertStrictEquals(
		report.outcomes.parse.error().unwrap(),
		payload,
		"the job's Failed should hold the same payload the hook saw",
	);
});
