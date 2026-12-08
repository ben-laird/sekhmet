/**
 * An `@sekhmet/effect` fiber owned by an app's `@sekhmet/lifetime`
 * lifetime. The app defers the fiber's cancel, so ending the app cancels the
 * fiber: its async work's cleanup runs, and its joiners hear `Cancelled`,
 * before the app's end report settles.
 *
 * Two gaps are pinned: `Cancelled` carries no cause (#213), and a throwing
 * cleanup goes to `console.error`, never the app's panic hook (#212).
 *
 * @module
 */

import { fork } from "@sekhmet/effect/fiber";
import { Cancelled } from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import { Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Err, Ok } from "@sekhmet/enum/result";
import { Lifetime } from "@sekhmet/lifetime";
import type { PanicRuntime } from "@sekhmet/panic";
import { assertEquals, assertNotEquals } from "@std/assert";
import { stub } from "@std/testing/mock";
import {
	effectRuntime,
	fiberToVow,
	recordingPanicRuntime,
	untilCancelled,
} from "../support/mod.ts";

/** What the app's lifetime ends with. */
type AppCause = "shutdown";

/** The cause the app ends with while its server fiber runs. */
const SHUTDOWN: AppCause = "shutdown";

/**
 * A fresh app lifetime, holding no value, under `panics`.
 *
 * @param panics The app's panic runtime
 * @returns The app's lifetime
 */
function appLifetime(panics: PanicRuntime): Lifetime<undefined, AppCause> {
	return new Lifetime<undefined, AppCause>({ value: undefined, panics });
}

Deno.test("ending a lifetime cancels the fiber it owns: the cleanup runs and joiners hear Cancelled before the end report", () => {
	// Given: an app lifetime, and a log of what happens as it ends
	const { panics, reported } = recordingPanicRuntime();
	const app = appLifetime(panics);
	const log: string[] = [];

	// Given: a server fiber that runs until cancelled, closing its socket then
	const server = fork(
		effectRuntime(sync()),
		untilCancelled({ onCancel: () => void log.push("close socket") }),
	);
	const joined = fiberToVow(server).map((result) => {
		log.push(result.isErr() ? "joiner: failed" : "joiner: succeeded");
		return result;
	});

	// Given: the app owns the server, through a deferred cancel
	app.defer(() => server.cancel());
	app.ended.whenDispatched((report) => {
		log.push(`ended: ${report.isOk() ? "ok" : "failed"}`);
	});

	// When: the app ends
	const report = app.end(SHUTDOWN).poll();

	// Then: the socket closed, then the joiner heard the failure, then the
	// app's report settled, all inside the call to end
	assertEquals(
		log,
		["close socket", "joiner: failed", "ended: ok"],
		"the fiber's cleanup and joiners should run before the app's end report settles",
	);

	assertEquals(
		joined.poll().expectReady("a sync fiber's cancel should settle at once"),
		Err(Cancelled()),
		"the joiner should see the server fiber Cancelled",
	);

	assertEquals(
		report.expectReady("a sync teardown should settle inside end"),
		Ok(SHUTDOWN),
		"the app's teardown should succeed with its cause",
	);

	assertEquals(reported, [], "nothing should panic on the way");
});

Deno.test("a fiber cancelled by its lifetime's end hears a bare Cancelled: the cause is only on the lifetime (pins #213)", () => {
	// Given: an app lifetime that owns a server fiber
	const { panics } = recordingPanicRuntime();
	const app = appLifetime(panics);
	const server = fork(
		effectRuntime(sync()),
		untilCancelled({ onCancel: () => undefined }),
	);
	const joined = fiberToVow(server);
	app.defer(() => server.cancel());

	// When: the app ends with its cause
	app.end(SHUTDOWN);

	// Then: the joiner sees Cancelled with no cause, which only the app's
	// ending signal still holds
	assertEquals(
		joined.poll().expectReady("a sync fiber's cancel should settle at once"),
		Err(Cancelled()),
		"today a cancelled fiber's error should be a bare Cancelled, with no cause",
	);

	assertEquals(
		app.ending.poll().expectReady("the app should have started ending"),
		SHUTDOWN,
		"the cause should be readable only from the app's ending signal",
	);
});

Deno.test({
	name: "a fiber cancelled by its lifetime's end hears Cancelled with the lifetime's cause (ignored until #213)",
	ignore: true,
	fn: () => {
		// Given: an app lifetime that owns a server fiber
		const { panics } = recordingPanicRuntime();
		const app = appLifetime(panics);
		const server = fork(
			effectRuntime(sync()),
			untilCancelled({ onCancel: () => undefined }),
		);
		const joined = fiberToVow(server);
		// The proposed cancel(cause) of #213
		// @ts-expect-error: cancel takes no cause yet (#213)
		app.defer((cause) => server.cancel(cause));

		// When: the app ends with its cause
		app.end(SHUTDOWN);

		// Then: the joiner reads the app's cause from the cancellation
		const result = joined
			.poll()
			.expectReady("a sync fiber's cancel should settle at once");
		// {}

		assertNotEquals(
			result,
			Err(Cancelled()),
			"a cancelled fiber's error should not be a bare Cancelled",
		);

		assertEquals(
			result,
			// @ts-expect-error: Cancelled carries no cause yet (#213)
			Err(Cancelled(SHUTDOWN)),
			"a cancelled fiber's error should carry the cause it was cancelled with",
		);
	},
});

Deno.test("a throwing cleanup of a fiber its lifetime cancels goes to console.error, not the app's panic hook (pins #212)", () => {
	// Given: an app lifetime under a recording panic runtime
	/** What the server's cleanup throws. */
	const CLOSE_FAILED = new Error("socket already closed");

	const { panics, reported } = recordingPanicRuntime();
	const app = appLifetime(panics);
	using errorLog = stub(console, "error");

	// Given: a server fiber whose cleanup throws, owned by the app
	const server = fork(
		effectRuntime(sync()),
		untilCancelled({
			onCancel: () => {
				throw CLOSE_FAILED;
			},
		}),
	);
	const joined = fiberToVow(server);
	app.defer(() => server.cancel());

	// When: the app ends
	const report = app.end(SHUTDOWN).poll();

	// Then: the joiner still heard Cancelled, and the app's teardown succeeded
	assertEquals(
		joined.poll().expectReady("a sync fiber's cancel should settle at once"),
		Err(Cancelled()),
		"a throwing cleanup should not stop the joiners hearing Cancelled",
	);

	assertEquals(
		report.expectReady("a sync teardown should settle inside end"),
		Ok(SHUTDOWN),
		"the app's teardown should succeed, since cancel swallowed the throw",
	);

	// Then: the throw went to console.error, and the panic hook never saw it
	assertEquals(
		errorLog.calls.map((call) => call.args[1]),
		[CLOSE_FAILED],
		"the cleanup's throw should be logged to console.error once",
	);

	assertEquals(
		reported,
		[],
		"today the app's panic hook should never see the cleanup's throw",
	);
});

Deno.test({
	name: "a throwing cleanup of a fiber its lifetime cancels is reported once through the runtime's panic boundary (ignored until #212)",
	ignore: true,
	fn: () => {
		// Given: an app lifetime and an effect runtime sharing one panic runtime
		/** What the server's cleanup throws. */
		const CLOSE_FAILED = new Error("socket already closed");

		const { panics, reported } = recordingPanicRuntime();
		const app = appLifetime(panics);
		using errorLog = stub(console, "error");
		const runtime = new Runtime({
			input: undefined,
			config: {
				scheduler: new Scheduler({ schedule: sync() }),
				// @ts-expect-error: the runtime takes no panic boundary yet (#212)
				panics,
			},
		});

		// Given: a server fiber whose cleanup throws, owned by the app
		const server = fork(
			runtime,
			untilCancelled({
				onCancel: () => {
					throw CLOSE_FAILED;
				},
			}),
		);
		app.defer(() => server.cancel());

		// When: the app ends
		app.end(SHUTDOWN);

		// Then: the throw was reported once, and nothing was logged
		assertEquals(
			reported,
			[CLOSE_FAILED],
			"the cleanup's throw should be reported once through the panic boundary",
		);

		assertEquals(
			errorLog.calls.length,
			0,
			"nothing should be written to console.error",
		);
	},
});
