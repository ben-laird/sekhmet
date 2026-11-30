import { Cancelled, defineJobs, runJobs, Succeeded } from "@sekhmet/job";
import { Lifetime } from "@sekhmet/lifetime";
import { definePanicRuntime } from "@sekhmet/panic";
import { assert, assertEquals } from "@std/assert";

/** What the app's lifetime ends with. */
type AppCause = "shutdown" | "done";

/** The cause the app ends with while a run is in flight. */
const SHUTDOWN: AppCause = "shutdown";

/** The cause the app ends with after a run has finished. */
const DONE: AppCause = "done";

/** The artifact the build job returns. */
const ARTIFACT = "dist";

/** Settles when `signal` aborts, rejecting with its reason, as a job body should. */
function untilAborted(signal: AbortSignal): Promise<never> {
	return new Promise((_resolve, reject) => {
		signal.addEventListener("abort", () => reject(signal.reason), {
			once: true,
		});
	});
}

Deno.test("a lifetime's ending, as the run's signal, cancels the jobs in flight with its cause", async () => {
	// Given: an app lifetime, and a job that serves until its signal aborts and
	// reports when it has started and what it was aborted with
	const app = new Lifetime<undefined, AppCause>({
		value: undefined,
		panics: definePanicRuntime(),
	});
	const reasons: unknown[] = [];
	let started!: () => void;
	const serving = new Promise<void>((resolve) => {
		started = resolve;
	});
	const { job } = defineJobs(() => ({}));
	const serve = job({
		name: "serve",
		run: (r) => {
			r.signal.addEventListener("abort", () => reasons.push(r.signal.reason), {
				once: true,
			});
			started();
			return untilAborted(r.signal);
		},
	});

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
	// Given: an app lifetime, and a build and a deploy that needs it, each
	// acquiring a child lifetime from the app that logs its release
	const app = new Lifetime<undefined, AppCause>({
		value: undefined,
		panics: definePanicRuntime(),
	});
	const log: string[] = [];
	const acquire = (name: string): void => {
		app
			.child({ value: name })
			.defer((cause) => void log.push(`release ${name}: ${cause}`));
	};
	const { job } = defineJobs(() => ({}));
	const build = job({
		name: "build",
		run: () => {
			acquire("build");
			return ARTIFACT;
		},
	});
	const deploy = job({
		name: "deploy",
		plan: (p) => ({ site: p.needs(build) }),
		run: (_r, { site }) => {
			acquire("deploy");
			return `deployed ${site}`;
		},
	});

	// When: the run finishes, then the app ends
	const report = (await runJobs({ jobs: { deploy } })).unwrap();
	const released = await app.end(DONE).wait();

	// Then: the run passed, and the app released deploy's child before build's,
	// each with its cause, in a teardown that succeeded
	assertEquals(
		report.outcomes.deploy,
		Succeeded(`deployed ${ARTIFACT}`),
		"deploy should succeed with the build's artifact",
	);

	assertEquals(
		log,
		[`release deploy: ${DONE}`, `release build: ${DONE}`],
		"the child acquired last should be released first, each with the app's cause",
	);

	assert(released.isOk(), "the app's teardown should succeed");
});
