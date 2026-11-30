/**
 * A `@sekhmet/job` run tied to an app's `@sekhmet/lifetime` lifetime. Passed
 * as the run's signal, the app's ending cancels the jobs in flight with its
 * cause; and the children the jobs acquire from the app are released, last
 * acquired first, when the app ends.
 *
 * @module
 */

import {
	Cancelled,
	defineJobs,
	type Job,
	runJobs,
	Succeeded,
} from "@sekhmet/job";
import { Lifetime } from "@sekhmet/lifetime";
import { definePanicRuntime } from "@sekhmet/panic";
import { assert, assertEquals } from "@std/assert";
import { untilAborted } from "../support/mod.ts";

/** What the app's lifetime ends with. */
type AppCause = "shutdown" | "done";

/** The cause the app ends with while a run is in flight. */
const SHUTDOWN: AppCause = "shutdown";

/** The cause the app ends with after a run has finished. */
const DONE: AppCause = "done";

/** The artifact the build job returns. */
const ARTIFACT = "dist";

/**
 * A fresh app lifetime, holding no value, under its own panic runtime.
 *
 * @returns The app's lifetime
 */
function appLifetime(): Lifetime<undefined, AppCause> {
	return new Lifetime<undefined, AppCause>({
		value: undefined,
		panics: definePanicRuntime(),
	});
}

/** A job that serves until its run's signal aborts. */
interface ServingJob {
	/** The job */
	readonly serve: Job<never, unknown>;
	/** Settles once the job is serving */
	readonly serving: Promise<void>;
}

/**
 * A job named `serve` that serves until its run's signal aborts, and hands
 * the abort's reason to `onAbort`.
 *
 * @param onAbort What to do with the reason the run's signal aborts with
 * @returns The job, with a promise that settles once it is serving
 */
function servingJob(onAbort: (reason: unknown) => void): ServingJob {
	const { promise: serving, resolve: started } = Promise.withResolvers<void>();
	const { job } = defineJobs(() => ({}));
	const serve = job({
		name: "serve",
		run: (r) => {
			r.signal.addEventListener("abort", () => onAbort(r.signal.reason), {
				once: true,
			});
			started();
			return untilAborted(r.signal);
		},
	});
	return { serve, serving };
}

/**
 * Acquires a child lifetime named `name` from `app`, whose cleanup logs
 * `release <name>: <cause>`.
 *
 * @param options.app The app to acquire the child from
 * @param options.name The child's value, and its name in the log
 * @param options.log Where the child's cleanup records its release
 */
function acquireChild({
	app,
	name,
	log,
}: {
	readonly app: Lifetime<undefined, AppCause>;
	readonly name: string;
	readonly log: string[];
}): void {
	app
		.child({ value: name })
		.defer((cause) => void log.push(`release ${name}: ${cause}`));
	// {}
}

Deno.test("a lifetime's ending, as the run's signal, cancels the jobs in flight with its cause", async () => {
	// Given: an app lifetime
	const app = appLifetime();

	// Given: a serving job that records what its signal aborts with
	const reasons: unknown[] = [];
	const { serve, serving } = servingJob((reason) => reasons.push(reason));

	// When: the run gets the app's ending as its signal, and the app ends once
	// the job is serving
	const running = runJobs({
		jobs: { serve },
		signal: app.ending.toAbortSignal(),
	});
	await serving;
	app.end(SHUTDOWN);
	const report = (await running).unwrap();

	// Then: the job ends Cancelled, having seen the app's cause as its abort
	// reason, and the run fails its verdict
	assertEquals(
		report.outcomes.serve,
		Cancelled(),
		"the serving job should end Cancelled when the app ends",
	);

	assertEquals(
		reasons,
		[SHUTDOWN],
		"the job's signal should abort once, with the app's cause as its reason",
	);

	assert(!report.passed, "a cancelled run should not pass");
});

Deno.test("children a run's jobs acquire from a lifetime are released in reverse acquisition order when it ends", async () => {
	// Given: an app lifetime
	const app = appLifetime();
	const log: string[] = [];

	// Given: a build, and a deploy that needs it, each acquiring a child
	// lifetime from the app
	const { job } = defineJobs(() => ({}));
	const build = job({
		name: "build",
		run: () => {
			acquireChild({ app, name: "build", log });
			return ARTIFACT;
		},
	});
	const deploy = job({
		name: "deploy",
		plan: (p) => ({ site: p.needs(build) }),
		run: (_r, { site }) => {
			acquireChild({ app, name: "deploy", log });
			return `deployed ${site}`;
		},
	});

	// When: the run finishes, then the app ends
	const report = (await runJobs({ jobs: { deploy } })).unwrap();
	const released = await app.end(DONE).wait();

	// Then: the run passed, with the build's artifact
	assertEquals(
		report.outcomes.deploy,
		Succeeded(`deployed ${ARTIFACT}`),
		"deploy should succeed with the build's artifact",
	);

	// Then: the app released deploy's child before build's, each with its
	// cause, in a teardown that succeeded
	assertEquals(
		log,
		[`release deploy: ${DONE}`, `release build: ${DONE}`],
		"the child acquired last should be released first, each with the app's cause",
	);

	assert(released.isOk(), "the app's teardown should succeed");
});
