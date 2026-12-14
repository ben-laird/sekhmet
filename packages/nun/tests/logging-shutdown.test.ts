/**
 * A logging library's back half: rate limiting, shipping and shutdown. A
 * chatty loop can flood a sink, so a rate limiter, written with `operator`,
 * passes so many records per window and drops the rest; when the window
 * closes it logs one warning saying how many it dropped, and a shutdown in
 * the middle of a window gets that warning just before the end.
 *
 * Records ship to a remote collector in batches, from async code: the
 * shipper reads the batched stream with `values()` and awaits its
 * transport for each batch. A failed batch is a value, kept and reported,
 * and the shipper carries on. The app's `Lifetime` owns the log stream's
 * sender and the shipper: ending the app closes the sender, which flushes
 * the last batch, and the shutdown resolves only once the shipper has sent
 * it. The wait for the shipper hangs on the sender's own lifetime, which
 * delivers its close before its cleanups run (R11, R17), so the order the
 * app adopts and defers in doesn't matter.
 *
 * Exercises `@sekhmet/nun`'s `operator` (its sink's `send` and `forward`,
 * and `release`), `values` and its `ended`, `VirtualScheduler`'s `pending`,
 * and `Sender` lifetimes, with `@sekhmet/lifetime`'s `Lifetime`, `defer`
 * and `adopt`.
 */

import * as core from "@sekhmet/enum/core/mini";
import { Err, Ok, type Result } from "@sekhmet/enum/result";
import { Lifetime } from "@sekhmet/lifetime";
import {
	type Cancel,
	channel,
	type Ending,
	operator,
	type Receiver,
	type Scheduler,
	VirtualScheduler,
} from "@sekhmet/nun";
import { definePanicRuntime, type PanicRuntime } from "@sekhmet/panic";
import type { Outcome } from "@sekhmet/panic/outcome";
import { assert, assertEquals } from "@std/assert";

/** How severe a record is. */
type Level = "debug" | "info" | "warn" | "error";

/** A record's structured context. */
type Fields = Readonly<Record<string, unknown>>;

/** One structured log record, as every sink sees it. */
interface LogRecord {
	readonly time: number;
	readonly level: Level;
	readonly message: string;
	readonly fields: Fields;
}

/** Why the collector refused a batch: expected, so typed. */
interface ShipError {
	readonly status: number;
}

/** What a shipper did by the time its stream ended. */
interface ShipReport {
	readonly sent: readonly string[];
	readonly failed: readonly string[];
	readonly end: Outcome<Ending>;
}

/** Why the app ended. */
type AppEnd = "shutdown";

/** How many records a window passes. */
const LIMIT = 2;

/** How long a rate-limit window lasts, in ms. */
const WINDOW_MS = 100;

/** How many records a shipped batch holds. */
const BATCH_SIZE = 2;

/** The status the collector answers with when it is overloaded. */
const OVERLOADED = 503;

/** A record logged at the clock's time, with no fields. */
function record({
	level,
	message,
	clock,
}: {
	readonly level: Level;
	readonly message: string;
	readonly clock: Pick<Scheduler, "now">;
}): LogRecord {
	return { time: clock.now(), level, message, fields: {} };
}

/**
 * Passes at most `limit` records per window, opened by the first record
 * after a quiet spell. When a window that dropped records closes, or the
 * stream ends, it logs one warning with the count, before the end.
 */
function rateLimit<R>({
	limit,
	window,
	scheduler,
}: {
	readonly limit: number;
	readonly window: number;
	readonly scheduler: Scheduler;
}): (source: Receiver<LogRecord, R>) => Receiver<LogRecord, R> {
	return (source) => {
		return operator({
			source,
			start: (sink) => {
				let passed = 0;
				let dropped = 0;
				let closeWindow: Cancel | undefined;
				const summarize = () => {
					if (dropped > 0) {
						sink.send({
							time: scheduler.now(),
							level: "warn",
							message: `rate limit dropped ${dropped} records`,
							fields: { dropped },
						});
					}
					passed = 0;
					dropped = 0;
					closeWindow = undefined;
				};
				return {
					observer: (signal) => {
						core.match(signal)({
							Next: (record) => {
								closeWindow ??= scheduler.schedule({
									work: summarize,
									delay: window,
								});
								if (passed < limit) {
									passed += 1;
									sink.send(record);
									return;
								}
								dropped += 1;
							},
							Ended: (end) => {
								closeWindow?.();
								summarize();
								sink.forward(end);
							},
						});
					},
					release: () => {
						closeWindow?.();
					},
				};
			},
		});
	};
}

/** Groups values into batches of `size`, flushing the rest at the end. */
function batch<T, R>(
	size: number,
): (source: Receiver<T, R>) => Receiver<readonly T[], R> {
	return (source) => {
		return operator({
			source,
			start: (sink) => {
				let pending: T[] = [];
				const flush = () => {
					if (pending.length === 0) return;
					const full = pending;
					pending = [];
					sink.send(full);
				};
				return {
					observer: (signal) => {
						core.match(signal)({
							Next: (value) => {
								pending.push(value);
								if (pending.length >= size) flush();
							},
							Ended: (end) => {
								flush();
								sink.forward(end);
							},
						});
					},
				};
			},
		});
	};
}

/**
 * Ships each batch through `transport`, one at a time, from async code,
 * until the stream ends; a refused batch is kept, and shipping goes on.
 */
async function ship({
	batches,
	transport,
}: {
	readonly batches: Receiver<readonly LogRecord[]>;
	readonly transport: (
		batch: readonly LogRecord[],
	) => Promise<Result<void, ShipError>>;
}): Promise<ShipReport> {
	const iterator = batches.values();
	const sent: string[] = [];
	const failed: string[] = [];
	for await (const records of iterator) {
		const label = records.map(({ message }) => message).join("+");
		const result = await transport(records);
		core.match(result)({
			Ok: () => void sent.push(label),
			Err: ({ status }) => void failed.push(`${label} (${status})`),
		});
	}
	return { sent, failed, end: await iterator.ended.wait() };
}

/** A collector that answers each batch on a later microtask. */
function collector(
	refuse: (batch: readonly LogRecord[]) => boolean,
): (batch: readonly LogRecord[]) => Promise<Result<void, ShipError>> {
	return async (batch) => {
		await Promise.resolve();
		if (refuse(batch)) return Err({ status: OVERLOADED });
		return Ok(undefined);
	};
}

/**
 * Starts an app's logging: a stream whose sender the app owns, shipped in
 * batches. The wait for the shipper hangs on the sender's lifetime, so
 * ending the app closes the sender, then waits for the shipper.
 */
function startLogging({
	panics,
	transport,
}: {
	readonly panics: PanicRuntime;
	readonly transport: (
		batch: readonly LogRecord[],
	) => Promise<Result<void, ShipError>>;
}): {
	readonly app: Lifetime<undefined, AppEnd>;
	readonly log: (message: string) => boolean;
	readonly report: Promise<ShipReport>;
} {
	const app = new Lifetime<undefined, AppEnd>({ value: undefined, panics });
	const records = channel<LogRecord>({ panics });
	const clock = new VirtualScheduler();
	const report = ship({
		batches: records.receiver.through(batch(BATCH_SIZE)),
		transport,
	});
	app.adopt({ child: records.sender.lifetime(), fromParent: () => undefined });
	records.sender.lifetime().defer(async () => void (await report));
	return {
		app,
		log: (message) => {
			const sent = records.sender.send(
				record({ level: "info", message, clock }),
			);
			return sent.isOk();
		},
		report,
	};
}

/** Each record's message, with a summary's count kept in its words. */
function messages(source: Receiver<LogRecord>): string[] {
	const heard: string[] = [];
	source.subscribe((signal) => {
		heard.push(
			core.match(signal)({
				Next: ({ time, message }) => `${time} ${message}`,
				Ended: () => "end",
			}),
		);
	});
	return heard;
}

Deno.test("a rate limiter passes two records per window, then says what it dropped", () => {
	// Given: a stream limited to two records per 100ms window
	const scheduler = new VirtualScheduler();
	const records = channel<LogRecord>({ panics: definePanicRuntime() });
	const heard = messages(
		records.receiver.through(
			rateLimit({ limit: LIMIT, window: WINDOW_MS, scheduler }),
		),
	);

	// When: a loop logs five records at once, and one more at 150ms
	for (let i = 1; i <= 5; i += 1) {
		const message = `retry ${i}`;
		records.sender.send(record({ level: "info", message, clock: scheduler }));
	}
	scheduler.schedule({
		work: () => {
			records.sender.send(
				record({ level: "info", message: "recovered", clock: scheduler }),
			);
		},
		delay: 150,
	});
	scheduler.run();

	// Then: two passed, the window's close at 100ms reported three dropped,
	// and the later record opened a new window
	assertEquals(
		heard,
		[
			"0 retry 1",
			"0 retry 2",
			"100 rate limit dropped 3 records",
			"150 recovered",
		],
		"the limiter should pass two, then summarize the rest",
	);
});

Deno.test("shutting down mid-window logs the dropped count before the end", () => {
	// Given: a rate-limited stream that has dropped a record in its window
	const scheduler = new VirtualScheduler();
	const records = channel<LogRecord>({ panics: definePanicRuntime() });
	const heard = messages(
		records.receiver.through(
			rateLimit({ limit: 1, window: WINDOW_MS, scheduler }),
		),
	);
	for (const message of ["first", "second"]) {
		records.sender.send(record({ level: "info", message, clock: scheduler }));
	}

	// When: the app shuts its stream down inside the window
	records.sender.close();

	// Then: the summary came just before the end, and the window's timer
	// was canceled, so nothing is left to run
	assertEquals(
		heard,
		["0 first", "0 rate limit dropped 1 records", "end"],
		"the summary should come before the end",
	);

	assertEquals(
		scheduler.pending(),
		[],
		"the window's timer should be canceled",
	);
});

Deno.test("shutting the app down ships the last batch before the shutdown resolves", async () => {
	// Given: an app shipping its records in pairs to a collector
	const logging = startLogging({
		panics: definePanicRuntime(),
		transport: collector(() => false),
	});

	// When: three records are logged, then the app shuts down
	for (const message of ["a", "b", "c"]) logging.log(message);
	const ended = await logging.app.end("shutdown").wait();

	// Then: by the time the shutdown resolved, the full pair and the last
	// record had both shipped, and the shipper saw the sender's close
	assert(ended.isOk(), "the shutdown should end cleanly");

	const report = await logging.report;

	assertEquals(report.sent, ["a+b", "c"], "every batch should have shipped");

	assert(
		report.end.isOkAnd((ending) => {
			return ending.isClosedAnd(({ by }) => by === "sender");
		}),
		"the shipper's stream should end with the sender's close",
	);
});

Deno.test("a batch the collector refuses is kept, and shipping carries on", async () => {
	// Given: an app whose collector is overloaded for the batch holding b
	const logging = startLogging({
		panics: definePanicRuntime(),
		transport: collector((batch) => {
			return batch.some(({ message }) => message === "b");
		}),
	});

	// When: five records are logged, then the app shuts down
	for (const message of ["a", "b", "c", "d", "e"]) logging.log(message);
	await logging.app.end("shutdown").wait();

	// Then: the refused batch was kept with its status, and the batches
	// after it shipped
	const report = await logging.report;

	assertEquals(
		report.failed,
		[`a+b (${OVERLOADED})`],
		"the refused batch should be kept with its status",
	);

	assertEquals(report.sent, ["c+d", "e"], "later batches should still ship");
});

Deno.test("after shutdown the app's logger is refused", async () => {
	// Given: an app that has shut down
	const logging = startLogging({
		panics: definePanicRuntime(),
		transport: collector(() => false),
	});
	logging.log("a");
	await logging.app.end("shutdown").wait();

	// When: a late callback logs
	const taken = logging.log("late");

	// Then: the record was refused, and only the first record shipped
	assert(!taken, "a record after shutdown should be refused");

	assertEquals(
		(await logging.report).sent,
		["a"],
		"only the record before shutdown should ship",
	);
});
