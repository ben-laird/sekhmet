/**
 * A logging library's sinks, fanned out from one stream of records. An
 * in-memory sink keeps records for a test or a debug panel. A console sink
 * formats each record as a line and hands it to an injected writer, so a
 * test can read what a terminal would show. A batching sink groups records
 * with an `operator`: it flushes when a batch fills, when a batch has
 * waited too long on the scheduler's clock, when the app asks through a
 * second channel of flush requests (its `start` subscribes to that one
 * itself), and whatever is left when the stream ends; its timer and that
 * subscription are released with it.
 *
 * Sinks fail. A writer that throws ends its own subscription with
 * `Panicked`, and the other sinks carry on, hearing every record. The panic
 * runtime's hook can log the failure into the same stream: the record is
 * queued behind the one being delivered, so every sink hears it next. A
 * supervisor watches one sink through its subscription's `ended`, which
 * says how that sink finished.
 *
 * The stream is hot: a record logged before a sink subscribes never reaches
 * it, and the logger's send still reads `Ok`. Attach sinks first.
 *
 * Exercises `@sekhmet/nun`'s `channel`, `subscribe`, `Subscription` and its
 * `ended`, `operator` (its sink and `release`), `filter` and
 * `VirtualScheduler`, with `@sekhmet/panic`'s hook.
 */

import * as core from "@sekhmet/enum/core/mini";
import {
	type Cancel,
	channel,
	operator,
	type Receiver,
	type Scheduler,
	type Subscription,
	VirtualScheduler,
} from "@sekhmet/nun";
import { definePanicRuntime, Panic } from "@sekhmet/panic";
import { assert, assertEquals } from "@std/assert";

/** How severe a record is. */
type Level = "debug" | "info" | "warn" | "error";

/** Each level's rank, lowest first, for thresholds. */
const SEVERITY: Readonly<Record<Level, number>> = {
	debug: 0,
	info: 1,
	warn: 2,
	error: 3,
};

/** A record's structured context. */
type Fields = Readonly<Record<string, unknown>>;

/** One structured log record, as every sink sees it. */
interface LogRecord {
	readonly time: number;
	readonly level: Level;
	readonly message: string;
	readonly fields: Fields;
}

/** An app asking every batching sink to ship what it holds now. */
type FlushRequest = "flush";

/** How many records a batch holds before it flushes. */
const BATCH_SIZE = 3;

/** How long a batch may wait before it flushes, in ms. */
const BATCH_WAIT_MS = 50;

/** What the failing writer's disk says. */
const DISK_FULL = "disk full";

/** A record at `level`, logged at `time`, with no fields. */
function record({
	level,
	message,
	time = 0,
}: {
	readonly level: Level;
	readonly message: string;
	readonly time?: number;
}): LogRecord {
	return { time, level, message, fields: {} };
}

/** Whether a record is at `level` or more severe. */
function atLeast(level: Level): (record: LogRecord) => boolean {
	return (record) => SEVERITY[record.level] >= SEVERITY[level];
}

/** A record as one console line: time, level, message, then `key=value`s. */
function formatLine({ time, level, message, fields }: LogRecord): string {
	const pairs = Object.entries(fields).map(([key, value]) => {
		return ` ${key}=${JSON.stringify(value)}`;
	});
	return `${time} ${level.toUpperCase()} ${message}${pairs.join("")}`;
}

/** An in-memory sink: the message of every record it hears. */
function memorySink(source: Receiver<LogRecord>): string[] {
	const messages: string[] = [];
	source.subscribe((signal) => {
		if (signal.isNext()) messages.push(signal.unwrap().message);
	});
	return messages;
}

/**
 * A console sink: each record at `level` or above, formatted and handed to
 * `write`, the stand-in for `console.log` or a file.
 */
function consoleSink({
	source,
	level,
	write,
}: {
	readonly source: Receiver<LogRecord>;
	readonly level: Level;
	readonly write: (line: string) => void;
}): Subscription {
	return source.filter(atLeast(level)).subscribe((signal) => {
		if (signal.isNext()) write(formatLine(signal.unwrap()));
	});
}

/**
 * Groups values into batches: a batch flushes when it holds `size` values,
 * when its first value has waited `wait` ms, when `flushes` asks, and when
 * the source ends, just before the end. Its timer and its subscription to
 * `flushes` are released when the output ends or closes.
 */
function batch<T, R>({
	size,
	wait,
	scheduler,
	flushes,
}: {
	readonly size: number;
	readonly wait: number;
	readonly scheduler: Scheduler;
	readonly flushes?: Receiver<FlushRequest, unknown>;
}): (source: Receiver<T, R>) => Receiver<readonly T[], R> {
	return (source) => {
		return operator({
			source,
			start: (sink) => {
				let pending: T[] = [];
				let cancelWait: Cancel | undefined;
				const flush = () => {
					cancelWait?.();
					cancelWait = undefined;
					if (pending.length === 0) return;
					const full = pending;
					pending = [];
					sink.send(full);
				};
				const requests = flushes?.subscribe((signal) => {
					if (signal.isNext()) flush();
				});
				return {
					observer: (signal) => {
						core.match(signal)({
							Next: (value) => {
								pending.push(value);
								if (pending.length >= size) {
									flush();
									return;
								}
								cancelWait ??= scheduler.schedule({ work: flush, delay: wait });
							},
							Ended: (end) => {
								flush();
								sink.forward(end);
							},
						});
					},
					release: () => {
						cancelWait?.();
						requests?.close();
					},
				};
			},
		});
	};
}

/** What a shipper received: each batch as its messages joined by `+`. */
function shipped(batches: Receiver<readonly LogRecord[]>): string[] {
	const heard: string[] = [];
	batches.subscribe((signal) => {
		core.match(signal)({
			Next: (records) => {
				heard.push(records.map(({ message }) => message).join("+"));
			},
			Ended: () => void heard.push("end"),
		});
	});
	return heard;
}

/** The message of a panic's cause, or a word for a cause that isn't one. */
function causeMessage(payload: unknown): string {
	if (payload instanceof Panic && payload.cause instanceof Error) {
		return payload.cause.message;
	}
	return "unknown failure";
}

Deno.test("one stream fans out to a memory sink and a console sink at warn", () => {
	// Given: a memory sink and a console sink that writes warnings and up
	const records = channel<LogRecord>({ panics: definePanicRuntime() });
	const lines: string[] = [];
	const memory = memorySink(records.receiver);
	consoleSink({
		source: records.receiver,
		level: "warn",
		write: (line) => void lines.push(line),
	});

	// When: an info record and a warning with fields are logged
	records.sender.send(record({ level: "info", message: "listening" }));
	records.sender.send({
		time: 7,
		level: "warn",
		message: "slow query",
		fields: { table: "users", ms: 812 },
	});

	// Then: memory kept both, and the console wrote the warning as a line
	assertEquals(
		memory,
		["listening", "slow query"],
		"the memory sink should keep every record",
	);

	assertEquals(
		lines,
		['7 WARN slow query table="users" ms=812'],
		"the console sink should write the warning, formatted",
	);
});

Deno.test("a batching sink flushes when a batch fills, and the rest at the end", () => {
	// Given: records batched three at a time for a shipper
	const scheduler = new VirtualScheduler();
	const records = channel<LogRecord>({ panics: definePanicRuntime() });
	const heard = shipped(
		records.receiver.through(
			batch({ size: BATCH_SIZE, wait: BATCH_WAIT_MS, scheduler }),
		),
	);

	// When: four records are logged at once, then the app finishes
	for (const message of ["a", "b", "c", "d"]) {
		records.sender.send(record({ level: "info", message }));
	}
	records.sender.done();

	// Then: the first three shipped as a full batch, and the fourth was
	// flushed by the end, before the shipper heard it
	assertEquals(
		heard,
		["a+b+c", "d", "end"],
		"a full batch should flush at once, and the rest just before the end",
	);
});

Deno.test("a batch that waits too long flushes on the clock", () => {
	// Given: records batched three at a time, or after 50ms
	const scheduler = new VirtualScheduler();
	const records = channel<LogRecord>({ panics: definePanicRuntime() });
	const heard = shipped(
		records.receiver.through(
			batch({ size: BATCH_SIZE, wait: BATCH_WAIT_MS, scheduler }),
		),
	);

	// When: a quiet app logs at 0ms, 10ms and 100ms
	for (const [time, message] of [
		[0, "a"],
		[10, "b"],
		[100, "c"],
	] as const) {
		scheduler.schedule({
			work: () => {
				records.sender.send(record({ level: "info", message, time }));
			},
			delay: time,
		});
	}
	scheduler.run();

	// Then: a and b flushed at 50ms, and c at 150ms, each by its timer
	assertEquals(
		heard,
		["a+b", "c"],
		"each batch should flush when its first record has waited 50ms",
	);

	assertEquals(scheduler.now(), 150, "the last flush should come at 150ms");
});

Deno.test("an app can ask a batching sink to flush now, through a second channel", () => {
	// Given: records batched three at a time, and a channel of flush
	// requests the batching sink also listens to
	const panics = definePanicRuntime();
	const scheduler = new VirtualScheduler();
	const records = channel<LogRecord>({ panics });
	const flushes = channel<FlushRequest>({ panics });
	const heard = shipped(
		records.receiver.through(
			batch({
				size: BATCH_SIZE,
				wait: BATCH_WAIT_MS,
				scheduler,
				flushes: flushes.receiver,
			}),
		),
	);

	// When: two records are logged, the app asks for a flush before a
	// risky step, and one more record follows before the app finishes
	for (const message of ["a", "b"]) {
		records.sender.send(record({ level: "info", message }));
	}
	flushes.sender.send("flush");
	records.sender.send(record({ level: "info", message: "c" }));
	records.sender.done();

	// Then: the request shipped the half-full batch at once, and the end
	// shipped the rest
	assertEquals(
		heard,
		["a+b", "c", "end"],
		"a flush request should ship the pending batch at once",
	);
});

Deno.test("a sink whose writer throws ends alone, and the other sinks hear on", () => {
	// Given: a quiet runtime, a memory sink and a console sink whose disk
	// fills up on the second line
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	const records = channel<LogRecord>({ panics });
	const memory = memorySink(records.receiver);
	const lines: string[] = [];
	const terminal = consoleSink({
		source: records.receiver,
		level: "debug",
		write: (line) => {
			if (lines.length === 1) throw new Error(DISK_FULL);
			lines.push(line);
		},
	});

	// When: three records are logged
	for (const message of ["one", "two", "three"]) {
		records.sender.send(record({ level: "info", message }));
	}

	// Then: the console sink ended Panicked at the second record, and memory
	// heard all three
	assert(
		terminal.status().isEndedAnd((outcome) => outcome.isPanicked()),
		"the failing sink's subscription should end Panicked",
	);

	assertEquals(lines, ["0 INFO one"], "the console should keep its first line");

	assertEquals(
		memory,
		["one", "two", "three"],
		"the healthy sink should hear every record",
	);
});

Deno.test("the panic hook logs a sink's failure into the stream it failed on", () => {
	// Given: a runtime whose hook logs each panic as an error record, a
	// memory sink, and a console sink whose disk is full
	const panics = definePanicRuntime();
	const records = channel<LogRecord>({ panics });
	panics.setHook(({ payload }) => {
		records.sender.send(
			record({
				level: "error",
				message: `sink failed: ${causeMessage(payload)}`,
			}),
		);
	});
	const memory = memorySink(records.receiver);
	const terminal = consoleSink({
		source: records.receiver,
		level: "debug",
		write: () => {
			throw new Error(DISK_FULL);
		},
	});

	// When: one record is logged
	records.sender.send(record({ level: "info", message: "hello" }));

	// Then: the hook's record was queued behind the first, so memory heard
	// the record, then the failure; the console sink had already ended
	assertEquals(
		memory,
		["hello", `sink failed: ${DISK_FULL}`],
		"the failure should be logged after the record that caused it",
	);

	assert(terminal.status().isEnded(), "the failing sink should have ended");
});

Deno.test("a sink's failure can be watched through its subscription's ended", () => {
	// Given: a quiet runtime, and a supervisor watching a console sink that
	// always throws
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	const records = channel<LogRecord>({ panics });
	const restarts: string[] = [];
	const terminal = consoleSink({
		source: records.receiver,
		level: "debug",
		write: () => {
			throw new Error(DISK_FULL);
		},
	});
	terminal.ended.whenDispatched((end) => {
		const panicked = end.isEndedAnd((outcome) => outcome.isPanicked());
		restarts.push(panicked ? "restart console" : "console detached");
	});

	// When: a record is logged
	records.sender.send(record({ level: "info", message: "hello" }));

	// Then: the sink's ended dispatched how it finished: panicked
	assertEquals(
		restarts,
		["restart console"],
		"the supervisor should learn the sink panicked",
	);
});

Deno.test("the stream is hot: a record logged before a sink subscribes is lost", () => {
	// Given: a stream with no sink yet
	const records = channel<LogRecord>({ panics: definePanicRuntime() });

	// When: the app logs while booting, then attaches its memory sink, then
	// logs again
	const early = records.sender.send(
		record({ level: "info", message: "booting" }),
	);
	const memory = memorySink(records.receiver);
	records.sender.send(record({ level: "info", message: "ready" }));

	// Then: the boot record was taken, by nobody, so only the later one
	// reached the sink
	assert(early.isOk(), "a send with no subscriber should still read Ok");

	assertEquals(memory, ["ready"], "the sink should hear only later records");
});
