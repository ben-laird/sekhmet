import { None, Some } from "@sekhmet/enum/option";
import { Ready } from "@sekhmet/enum/poll";
import { Ok } from "@sekhmet/enum/result";
import { Cancelled, defineJobs, runJobs } from "@sekhmet/job";
import { Adoption, Lifetime, Resource } from "@sekhmet/lifetime";
import { assertEquals } from "@std/assert";
import { recordingPanicRuntime, untilAborted } from "../support/mod.ts";

/** What the app's lifetime ends with. */
type AppCause = "shutdown" | "done";

/** A database connection, as the tests' resource acquires it. */
interface Connection {
	/** The DB_URL it connects to */
	readonly url: string;
}

Deno.test("a resource still starting when the app ends is released at once with the app's cause, and its job ends Cancelled", async () => {
	// Given: an app lifetime, a database resource whose async init waits on a
	// deferred, and a job that starts it, adopts it into the app, and stops
	// with its signal's abort if the app has ended by then
	/** The cause the app ends with while the database is still starting. */
	const SHUTDOWN: AppCause = "shutdown";

	/** The DB_URL the database connects to. */
	const DB_URL = "postgres://db";

	const { panics, reported } = recordingPanicRuntime();
	const app = new Lifetime<undefined, AppCause>({ value: undefined, panics });
	const log: string[] = [];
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

	// When: the app ends while init is pending, and init then connects
	const running = runJobs({
		jobs: { migrate },
		signal: app.ending.toAbortSignal(),
	});
	await initStarted;
	const appEnded = app.end(SHUTDOWN).poll();
	connect({ url: DB_URL });
	const report = (await running).unwrap();

	// Then: the app had already ended; adopting the new lifetime into it
	// answered ParentEnded and ran deinit at once, with the app's cause,
	// before adopt returned; the job ended Cancelled; nothing panicked
	assertEquals(
		appEnded,
		Ready(Ok(SHUTDOWN)),
		"the app should end cleanly, at once, with nothing on its stack",
	);

	assertEquals(
		adoptions,
		[new Adoption("ParentEnded")],
		"adopting into an ended app should answer ParentEnded",
	);

	assertEquals(
		log,
		[`close ${DB_URL}: ${SHUTDOWN}`, "adopted"],
		"deinit should run inside adopt, with the app's cause",
	);

	assertEquals(
		report.outcomes.migrate,
		Cancelled(),
		"the job should end Cancelled, stopping with its run's abort",
	);

	assertEquals(reported, [], "nothing should panic on the way");
});

Deno.test("a job's cleanup runs after the app's resources close when the app ends", async () => {
	// Given: an app lifetime with a database child, and a job serving until
	// its signal aborts, whose cleanup reads the database's value
	/** The cause the app ends with while the job is serving. */
	const SHUTDOWN: AppCause = "shutdown";

	/** The value the database lifetime holds. */
	const DB = "db";

	const { panics, reported } = recordingPanicRuntime();
	const app = new Lifetime<undefined, AppCause>({ value: undefined, panics });
	const db = app.child({ value: DB });
	const log: string[] = [];
	db.defer((cause) => void log.push(`close db: ${cause}`));
	const { promise: serving, resolve: started } = Promise.withResolvers<void>();
	const { job } = defineJobs(() => ({}));
	const serve = job({
		name: "serve",
		run: (r) => {
			r.cleanup.defer(() => {
				log.push(`job cleanup sees ${db.value().isSome() ? "db" : "nothing"}`);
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
	const appEnded = app.end(SHUTDOWN).poll();
	const report = (await running).unwrap();

	// Then: the app drained its stack inside end, so the database closed
	// first, and the job's cleanup, run in a later microtask, found it gone
	assertEquals(
		appEnded,
		Ready(Ok(SHUTDOWN)),
		"the app should end at once: nothing on its stack waits for the run",
	);

	assertEquals(
		log,
		[`close db: ${SHUTDOWN}`, "job cleanup sees nothing"],
		"the database should close before the job's cleanup runs",
	);

	assertEquals(db.value(), None(), "the database should have ended");

	assertEquals(
		report.outcomes.serve,
		Cancelled(),
		"the serving job should end Cancelled when the app ends",
	);

	assertEquals(reported, [], "nothing should panic on the way");
});

Deno.test("a job's cleanup runs before the app's resources close when the app defers the run after them", async () => {
	// Given: an app lifetime with a database child, a job serving until its
	// signal aborts whose cleanup reads the database's value, and the app
	// deferring the run after the database, so its teardown awaits the run first
	/** The cause the app ends with while the job is serving. */
	const SHUTDOWN: AppCause = "shutdown";

	/** The value the database lifetime holds. */
	const DB = "db";

	const { panics, reported } = recordingPanicRuntime();
	const app = new Lifetime<undefined, AppCause>({ value: undefined, panics });
	const db = app.child({ value: DB });
	const log: string[] = [];
	db.defer((cause) => void log.push(`close db: ${cause}`));
	const seen: unknown[] = [];
	const { promise: serving, resolve: started } = Promise.withResolvers<void>();
	const { job } = defineJobs(() => ({}));
	const serve = job({
		name: "serve",
		run: (r) => {
			r.cleanup.defer(() => {
				seen.push(db.value());
				log.push("job cleanup");
			});
			started();
			return untilAborted(r.signal);
		},
	});
	const running = runJobs({
		jobs: { serve },
		signal: app.ending.toAbortSignal(),
	});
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
