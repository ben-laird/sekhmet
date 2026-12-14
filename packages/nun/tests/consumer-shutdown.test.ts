/**
 * Flushing an async consumer at shutdown. A log shipper reads a receiver
 * with `for await`, and the app waits for it before it finishes ending.
 * Where that wait hangs decides whether shutdown finishes. Hung on the
 * sender's own lifetime, it runs after subscribers have heard the sender's
 * close, which a view delivers as its lifetime starts ending, before its
 * cleanups (R11). So shutdown finishes in either registration order. Hung
 * on the app's lifetime after the sender is adopted, it runs first (an
 * app's teardown is last in, first out) and waits for a close that only a
 * later cleanup would send: shutdown hangs (#331).
 *
 * Exercises `@sekhmet/nun`'s `values()` with `@sekhmet/lifetime`'s
 * `defer`, `adopt` and `end`.
 */

import { Lifetime } from "@sekhmet/lifetime";
import { channel, type Receiver, type Sender } from "@sekhmet/nun";
import { definePanicRuntime } from "@sekhmet/panic";
import { assert, assertEquals } from "@std/assert";

/** Why the app ends. */
type AppEnd = "shutdown";

/** The cause every scenario ends the app with. */
const SHUTDOWN: AppEnd = "shutdown";

/** The record the app logs just before it shuts down. */
const LAST_RECORD = "last record";

/** A running app: its lifetime and the log channel it ships. */
interface App {
	readonly app: Lifetime<undefined, AppEnd>;
	readonly log: { readonly sender: Sender<string> };
	readonly shipper: Shipper;
}

/** A consumer that ships every record it reads, until the stream ends. */
interface Shipper {
	readonly shipped: readonly string[];
	readonly done: Promise<void>;
}

/** Starts a shipper: a `for await` loop over the receiver's values. */
function startShipper(records: Receiver<string>): Shipper {
	const shipped: string[] = [];
	const iterator = records.values();
	const done = (async () => {
		for await (const record of iterator) {
			shipped.push(record);
		}
	})();
	return { shipped, done };
}

/** Starts an app with a log channel and a shipper already reading it. */
function startApp(): App {
	const panics = definePanicRuntime();
	const log = channel<string>({ panics });
	return {
		app: new Lifetime<undefined, AppEnd>({ value: undefined, panics }),
		log,
		shipper: startShipper(log.receiver),
	};
}

/** Lets every pending microtask and the next macrotask run. */
function settle(): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, 0));
}

Deno.test("adopt the sender, then hang the wait on its lifetime: shutdown finishes", async () => {
	// Given: an app that adopts the log's sender first, then hangs the
	// shipper's wait on the sender's own lifetime
	const { app, log, shipper } = startApp();
	app.adopt({ child: log.sender.lifetime(), fromParent: () => undefined });
	log.sender.lifetime().defer(async () => void (await shipper.done));

	// When: the app logs one last record, then shuts down
	log.sender.send(LAST_RECORD);
	const report = await app.end(SHUTDOWN).wait();

	// Then: shutdown finished cleanly, after the last record was shipped
	assert(report.isOk(), "shutdown should finish with an Ok report");

	assertEquals(
		shipper.shipped,
		[LAST_RECORD],
		"the shipper should have shipped the last record",
	);
});

Deno.test("hang the wait on the sender's lifetime, then adopt it: shutdown finishes", async () => {
	// Given: the same app, registered the other way around
	const { app, log, shipper } = startApp();
	log.sender.lifetime().defer(async () => void (await shipper.done));
	app.adopt({ child: log.sender.lifetime(), fromParent: () => undefined });

	// When: the app logs one last record, then shuts down
	log.sender.send(LAST_RECORD);
	const report = await app.end(SHUTDOWN).wait();

	// Then: the order didn't matter
	assert(report.isOk(), "shutdown should finish with an Ok report");

	assertEquals(
		shipper.shipped,
		[LAST_RECORD],
		"the shipper should have shipped the last record",
	);
});

Deno.test("adopt the sender, then hang the wait on the app's lifetime: shutdown hangs", async () => {
	// Given: an app that adopts the sender, then hangs the shipper's wait on
	// its own lifetime, so the wait runs first
	const { app, log, shipper } = startApp();
	app.adopt({ child: log.sender.lifetime(), fromParent: () => undefined });
	app.defer(async () => void (await shipper.done));

	// When: the app logs one last record, shuts down, and everything that
	// can run has run
	log.sender.send(LAST_RECORD);
	const ended = app.end(SHUTDOWN);
	await settle();

	// Then: the app is stuck ending: the wait awaits the sender's close,
	// which only the cleanup after it would send
	assert(app.phase().isEnding(), "the app should still be ending");

	assert(ended.poll().isPending(), "shutdown should not have finished");

	assert(
		log.sender.lifetime().phase().isAlive(),
		"the sender should still be open",
	);

	// When: the sender is closed by hand, releasing the wait
	log.sender.close();
	const report = await ended.wait();

	// Then: shutdown finishes, so the test leaks nothing
	assert(report.isOk(), "shutdown should finish once the sender closes");

	assertEquals(
		shipper.shipped,
		[LAST_RECORD],
		"the shipper should have shipped the last record",
	);
});
