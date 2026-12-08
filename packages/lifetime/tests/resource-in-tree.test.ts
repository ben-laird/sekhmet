/**
 * A started resource adopted into an app's lifetime: `Resource.start` gives a
 * connection its own `Lifetime`, `adopt` hangs it on the app's with a
 * `fromParent` mapper from the app's cause to the connection's, and ending the
 * app releases the tree in reverse acquisition order. Exercises
 * `@sekhmet/lifetime`'s `Resource` and `Lifetime`, under a `@sekhmet/panic`
 * runtime.
 */

import { Lifetime, Resource } from "@sekhmet/lifetime";
import { definePanicRuntime } from "@sekhmet/panic";
import { assert, assertEquals } from "@std/assert";

/** What the app's lifetime ends with. */
type AppCause = "shutdown";

/** What a connection is told when it is released. */
interface ConnectionCause {
	/** Whether the release drains in-flight queries first */
	readonly drain: boolean;
}

/** The URL the connection resource is started with. */
const DATABASE_URL = "postgres://app";

/** The cause the app ends with. */
const SHUTDOWN: AppCause = "shutdown";

Deno.test("a started resource adopted with fromParent is released with the mapped cause, in reverse acquisition order", () => {
	// Given: an app lifetime that defers a cleanup, then adopts a started
	// connection resource whose own causes it maps from the app's
	const log: string[] = [];
	const panics = definePanicRuntime();
	const app = new Lifetime<undefined, AppCause>({ value: undefined, panics });
	app.defer((cause) => void log.push(`close logs: ${cause}`));
	const database = new Resource<string, string, ConnectionCause>({
		init: (url, setup) => {
			log.push(`open ${url}`);
			setup.defer(() => void log.push("release pool"));
			return url;
		},
		deinit: (url, { drain }) => void log.push(`close ${url}: drain ${drain}`),
	});
	const connection = database
		.start({ input: DATABASE_URL, panics })
		.poll()
		.expectReady("a sync init should settle at once")
		.unwrap();
	app.adopt({
		child: connection,
		fromParent: (cause) => ({ drain: cause === SHUTDOWN }),
	});

	// When: the app ends
	app.end(SHUTDOWN);

	// Then: the connection, acquired last, is released first with the mapped
	// cause and its init's setup after it, and the app's own cleanup runs last
	assertEquals(
		log,
		[
			`open ${DATABASE_URL}`,
			`close ${DATABASE_URL}: drain true`,
			"release pool",
			`close logs: ${SHUTDOWN}`,
		],
		"teardown should release the adopted resource first, then the app's cleanup",
	);

	assert(
		connection.value().isNone(),
		"the connection should hold no value once the app has ended",
	);
});
