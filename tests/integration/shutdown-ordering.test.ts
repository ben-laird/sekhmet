/**
 * What runs first when an app shuts down with jobs in flight. An app's
 * `@sekhmet/lifetime` lifetime ends a `@sekhmet/job` run through its ending
 * signal: a resource still starting is released at once, and the app's own
 * resources close before the jobs' cleanups run, unless the app defers the
 * run after them, so its teardown waits for the run first.
 *
 * @module
 */

import { None, Some } from "@sekhmet/enum/option";
import { Ready } from "@sekhmet/enum/poll";
import { Ok } from "@sekhmet/enum/result";
import { Cancelled, defineJobs, type Job, runJobs } from "@sekhmet/job";
import { type Adoption, Lifetime, Resource } from "@sekhmet/lifetime";
import { ParentEnded } from "@sekhmet/lifetime/adoption";
import { assertEquals } from "@std/assert";
import { recordingPanicRuntime, untilAborted } from "../support/mod.ts";

/** What the app's lifetime ends with. */
type AppCause = "shutdown" | "done";

/** A database connection, as the tests' resource acquires it. */
interface Connection {
	/** The DB_URL it connects to */
	readonly url: string;
}

/** The cause the app ends with while work is still in flight. */
const SHUTDOWN: AppCause = "shutdown";

/** The DB_URL the starting database connects to. */
const DB_URL = "postgres://db";

/** The value the app's database child holds. */
const DB = "db";

/** A database resource whose init the test lets connect when it chooses. */
interface SlowDatabase {
	/** The resource, whose deinit logs the connection it closes and why */
	readonly database: Resource<string, Connection, AppCause>;
	/** Settles once init has started */
	readonly initStarted: Promise<void>;
	/** Lets the pending init finish with this connection */
	readonly connect: (connection: Connection) => void;
}

/**
 * A database resource whose async init waits until the test calls
 * `connect`, and whose deinit logs `close <url>: <cause>`.
 *
 * @param options.log Where deinit records each close
 * @returns The resource, with hooks to see init start and to let it connect
 */
function slowDatabase({ log }: { readonly log: string[] }): SlowDatabase {
	const { promise: initStarted, resolve: startInit } =
		Promise.withResolvers<void>();
	const { promise: connected, resolve: connect } =
		Promise.withResolvers<Connection>();
	const database = new Resource<string, Connection, AppCause>({
		init: () => {
			startInit();
			return connected;
		},
		deinit: (connection, cause) => {
			log.push(`close ${connection.url}: ${cause}`);
		},
	});
	return { database, initStarted, connect };
}

/**
 * Gives `app` a database child holding {@link DB}, whose cleanup logs
 * `close db: <cause>`.
 *
 * @param options.app The app to acquire the database from
 * @param options.log Where the database's cleanup records its close
 * @returns The database's lifetime
 */
function databaseChild({
	app,
	log,
}: {
	readonly app: Lifetime<undefined, AppCause>;
	readonly log: string[];
}): Lifetime<string, AppCause> {
	const db = app.child({ value: DB });
	db.defer((cause) => void log.push(`close db: ${cause}`));
	return db;
}

/** A job that serves until its run's signal aborts. */
interface ServingJob {
	/** The job */
	readonly serve: Job<never, unknown>;
	/** Settles once the job is serving */
	readonly serving: Promise<void>;
}

/**
 * A job named `serve` that defers `cleanup` on its cleanup stack, then
 * serves until its run's signal aborts.
 *
 * @param cleanup What the job's cleanup does when the run ends
 * @returns The job, with a promise that settles once it is serving
 */
function servingJob(cleanup: () => void): ServingJob {
	const { promise: serving, resolve: started } = Promise.withResolvers<void>();
	const { job } = defineJobs(() => ({}));
	const serve = job({
		name: "serve",
		run: (r) => {
			r.cleanup.defer(cleanup);
			started();
			return untilAborted(r.signal);
		},
	});
	return { serve, serving };
}

Deno.test("a resource still starting when the app ends is released at once with the app's cause, and its job ends Cancelled", async () => {
	// Given: an app lifetime
	const { panics, reported } = recordingPanicRuntime();
	const app = new Lifetime<undefined, AppCause>({ value: undefined, panics });

	// Given: a database whose init waits until the test lets it connect
	const log: string[] = [];
	const { database, initStarted, connect } = slowDatabase({ log });

	// Given: a job that starts the database, adopts it into the app, and
	// stops with its signal's abort if the app has ended by then
	const adoptions: Adoption[] = [];
	const { job } = defineJobs(() => ({}));
	const migrate = job({
		name: "migrate",
		run: async (r) => {
			const started = await database.start({ input: DB_URL, panics }).wait();
			const adoption = app.adopt({ child: started.unwrap() });
			log.push("adopted");
			adoptions.push(adoption);
			r.signal.throwIfAborted();
		},
	});

	// When: the job runs on the app's ending, the app ends while init is
	// pending, and init then connects
	const running = runJobs({
		jobs: { migrate },
		signal: app.ending.toAbortSignal(),
	});
	await initStarted;
	const appEnded = app.end(SHUTDOWN).poll();
	connect({ url: DB_URL });
	const report = (await running).unwrap();

	// Then: the app had already ended, with nothing on its stack
	assertEquals(
		appEnded,
		Ready(Ok(SHUTDOWN)),
		"the app should end cleanly, at once, with nothing on its stack",
	);

	// Then: adopting into it answered ParentEnded and ran deinit at once,
	// with the app's cause, before adopt returned
	assertEquals(
		adoptions,
		[ParentEnded()],
		"adopting into an ended app should answer ParentEnded",
	);

	assertEquals(
		log,
		[`close ${DB_URL}: ${SHUTDOWN}`, "adopted"],
		"deinit should run inside adopt, with the app's cause",
	);

	// Then: the job ended Cancelled, and nothing panicked
	assertEquals(
		report.outcomes.migrate,
		Cancelled(),
		"the job should end Cancelled, stopping with its run's abort",
	);

	assertEquals(reported, [], "nothing should panic on the way");
});

Deno.test("a job's cleanup runs after the app's resources close when the app ends", async () => {
	// Given: an app lifetime with a database child
	const { panics, reported } = recordingPanicRuntime();
	const app = new Lifetime<undefined, AppCause>({ value: undefined, panics });
	const log: string[] = [];
	const db = databaseChild({ app, log });

	// Given: a serving job whose cleanup logs whether the database is there
	const { serve, serving } = servingJob(() => {
		log.push(`job cleanup sees ${db.value().isSome() ? "db" : "nothing"}`);
	});

	// When: the job runs on the app's ending, and the app ends once the job
	// is serving
	const running = runJobs({
		jobs: { serve },
		signal: app.ending.toAbortSignal(),
	});
	await serving;
	const appEnded = app.end(SHUTDOWN).poll();
	const report = (await running).unwrap();

	// Then: the app drained its stack inside end, without waiting for the run
	assertEquals(
		appEnded,
		Ready(Ok(SHUTDOWN)),
		"the app should end at once: nothing on its stack waits for the run",
	);

	// Then: so the database closed first, and the job's cleanup, run in a
	// later microtask, found it gone
	assertEquals(
		log,
		[`close db: ${SHUTDOWN}`, "job cleanup sees nothing"],
		"the database should close before the job's cleanup runs",
	);

	assertEquals(db.value(), None(), "the database should have ended");

	// Then: the job ended Cancelled, and nothing panicked
	assertEquals(
		report.outcomes.serve,
		Cancelled(),
		"the serving job should end Cancelled when the app ends",
	);

	assertEquals(reported, [], "nothing should panic on the way");
});

Deno.test("a job's cleanup runs before the app's resources close when the app defers the run after them", async () => {
	// Given: an app lifetime with a database child
	const { panics, reported } = recordingPanicRuntime();
	const app = new Lifetime<undefined, AppCause>({ value: undefined, panics });
	const log: string[] = [];
	const db = databaseChild({ app, log });

	// Given: a serving job whose cleanup records the database's value
	const seen: unknown[] = [];
	const { serve, serving } = servingJob(() => {
		seen.push(db.value());
		log.push("job cleanup");
	});

	// Given: the job running on the app's ending, and the app deferring the
	// run after the database, so its teardown awaits the run first
	const running = runJobs({
		jobs: { serve },
		signal: app.ending.toAbortSignal(),
	});
	// A cleanup returns void or a promise of it: drop the run's report, keep
	// the wait, so the stack's later entries (the database) wait for the run.
	app.defer(() => running.then(() => {}));

	// When: the app ends once the job is serving
	await serving;
	const ended = await app.end(SHUTDOWN).wait();
	const report = (await running).unwrap();

	// Then: the app's teardown waited for the run, so the job's cleanup saw
	// the database alive, and the database closed after it
	assertEquals(
		seen,
		[Some(DB)],
		"the job's cleanup should still see the database's value",
	);

	assertEquals(
		log,
		["job cleanup", `close db: ${SHUTDOWN}`],
		"the database should close after the job's cleanup",
	);

	// Then: the teardown succeeded, the job ended Cancelled, and nothing
	// panicked
	assertEquals(
		ended,
		Ok(SHUTDOWN),
		"the app's teardown should succeed, with its cause",
	);

	assertEquals(
		report.outcomes.serve,
		Cancelled(),
		"the serving job should end Cancelled when the app ends",
	);

	assertEquals(reported, [], "nothing should panic on the way");
});
