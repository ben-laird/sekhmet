/**
 * A logging library's front half, built on one channel: the `Logger` an app
 * calls, and the stream of structured records it feeds. A record carries a
 * level, a message, its fields and a time read from an injected clock, so a
 * `VirtualScheduler` makes every timestamp exact. A child logger is a
 * logger over the same sender with more context fields; the call's own
 * fields win over the child's, and the child's over its parent's.
 *
 * Everything after the sender is a view of the stream. Redaction is one
 * `map` shared by every sink, so it runs once per record however many
 * sinks listen. Each sink picks its own threshold with a `filter`, and
 * sampling is a `filter` with a counter. Once the stream has closed, a
 * logger's call is refused, and the caller can tell.
 *
 * Exercises `@sekhmet/nun`'s `channel`, `Sender`, `map`, `filter` and
 * `VirtualScheduler`, with `@sekhmet/enum`'s `Result`.
 */

import type { Result } from "@sekhmet/enum/result";
import {
	channel,
	type Ending,
	type Receiver,
	type Scheduler,
	type Sender,
	VirtualScheduler,
} from "@sekhmet/nun";
import { definePanicRuntime } from "@sekhmet/panic";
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

/** A record's structured context: whatever the caller wants to keep. */
type Fields = Readonly<Record<string, unknown>>;

/** One structured log record, as every sink sees it. */
interface LogRecord {
	readonly time: number;
	readonly level: Level;
	readonly message: string;
	readonly fields: Fields;
}

/** What an app passes to log one record. */
interface Entry {
	readonly level: Level;
	readonly message: string;
	readonly fields?: Fields;
}

/** What an app holds: a way to log, and a way to add context. */
interface Logger {
	/** Logs one record; `Err` says how the stream had already ended. */
	readonly log: (entry: Entry) => Result<void, Ending>;
	/** A logger whose records all carry `fields` too. */
	readonly child: (fields: Fields) => Logger;
}

/** What a field that must not be logged reads as. */
const REDACTED = "[redacted]";

/**
 * A logger that stamps each record with the clock's time and sends it,
 * with `context` under the call's own fields.
 */
function createLogger({
	sender,
	clock,
	context = {},
}: {
	readonly sender: Sender<LogRecord>;
	readonly clock: Pick<Scheduler, "now">;
	readonly context?: Fields;
}): Logger {
	return {
		log: ({ level, message, fields = {} }) => {
			return sender.send({
				time: clock.now(),
				level,
				message,
				fields: { ...context, ...fields },
			});
		},
		child: (fields) => {
			return createLogger({
				sender,
				clock,
				context: { ...context, ...fields },
			});
		},
	};
}

/** Whether a record is at `level` or more severe. */
function atLeast(level: Level): (record: LogRecord) => boolean {
	return (record) => SEVERITY[record.level] >= SEVERITY[level];
}

/** Replaces the value of each field named in `keys`. */
function redact(keys: readonly string[]): (record: LogRecord) => LogRecord {
	return (record) => {
		const fields = Object.fromEntries(
			Object.entries(record.fields).map(([key, value]) => {
				return [key, keys.includes(key) ? REDACTED : value];
			}),
		);
		return { ...record, fields };
	};
}

/**
 * Keeps one in every `every` debug records, the first of each run, and
 * every record above debug.
 */
function sampleDebug(every: number): (record: LogRecord) => boolean {
	let seen = 0;
	return (record) => {
		if (record.level !== "debug") return true;
		seen += 1;
		return (seen - 1) % every === 0;
	};
}

/** An in-memory sink: every record it hears, and whether its stream ended. */
function memorySink(source: Receiver<LogRecord>): {
	readonly records: LogRecord[];
	readonly ended: () => boolean;
} {
	const records: LogRecord[] = [];
	const subscription = source.subscribe((signal) => {
		if (signal.isNext()) records.push(signal.unwrap());
	});
	return { records, ended: () => subscription.status().isEnded() };
}

/** A sink's one-line view of a record: its level and message. */
function headline(record: LogRecord): string {
	return `${record.level} ${record.message}`;
}

Deno.test("a record carries its level, message, fields and the clock's time", () => {
	// Given: a logger on a virtual clock, and a sink keeping every record
	const scheduler = new VirtualScheduler();
	const records = channel<LogRecord>({ panics: definePanicRuntime() });
	const logger = createLogger({ sender: records.sender, clock: scheduler });
	const memory = memorySink(records.receiver);

	// When: the app logs at 5ms and at 12ms
	scheduler.schedule({
		work: () => {
			logger.log({ level: "info", message: "listening", fields: { port: 80 } });
		},
		delay: 5,
	});
	scheduler.schedule({
		work: () => void logger.log({ level: "warn", message: "slow request" }),
		delay: 12,
	});
	scheduler.run();

	// Then: each record holds what was logged, at the clock's time
	assertEquals(
		memory.records,
		[
			{ time: 5, level: "info", message: "listening", fields: { port: 80 } },
			{ time: 12, level: "warn", message: "slow request", fields: {} },
		],
		"each record should carry its level, message, fields and time",
	);
});

Deno.test("a child logger adds its context; a call's own fields win over it", () => {
	// Given: a request logger, a child of the app's, and a handler's
	// logger, a child of that
	const records = channel<LogRecord>({ panics: definePanicRuntime() });
	const app = createLogger({
		sender: records.sender,
		clock: new VirtualScheduler(),
		context: { service: "api" },
	});
	const request = app.child({ requestId: "r-1", user: "anonymous" });
	const handler = request.child({ route: "/login" });
	const memory = memorySink(records.receiver);

	// When: the handler logs with a field the request logger also set
	handler.log({ level: "info", message: "signed in", fields: { user: "ada" } });

	// Then: the record has every ancestor's context, and the call's user
	assertEquals(
		memory.records.map(({ fields }) => fields),
		[{ service: "api", requestId: "r-1", user: "ada", route: "/login" }],
		"the record should merge context from the root down to the call",
	);
});

Deno.test("each sink keeps its own threshold: one stream, two filters", () => {
	// Given: a debug sink and a sink that keeps warnings and errors only
	const records = channel<LogRecord>({ panics: definePanicRuntime() });
	const logger = createLogger({
		sender: records.sender,
		clock: new VirtualScheduler(),
	});
	const everything = memorySink(records.receiver);
	const alerts = memorySink(records.receiver.filter(atLeast("warn")));

	// When: the app logs one record at each level
	for (const level of ["debug", "info", "warn", "error"] as const) {
		logger.log({ level, message: `a ${level} record` });
	}

	// Then: the debug sink heard all four, the alert sink the last two
	assertEquals(
		everything.records.map(headline),
		[
			"debug a debug record",
			"info a info record",
			"warn a warn record",
			"error a error record",
		],
		"the debug sink should hear every level",
	);

	assertEquals(
		alerts.records.map(headline),
		["warn a warn record", "error a error record"],
		"the alert sink should hear warn and error only",
	);
});

Deno.test("redaction is one shared view: it runs once per record, whatever the sinks", () => {
	// Given: a redacting view that counts its runs, heard by three sinks
	const records = channel<LogRecord>({ panics: definePanicRuntime() });
	const logger = createLogger({
		sender: records.sender,
		clock: new VirtualScheduler(),
	});
	let runs = 0;
	const hide = redact(["password", "token"]);
	const redacted = records.receiver.map((record) => {
		runs += 1;
		return hide(record);
	});
	const sinks = [
		memorySink(redacted),
		memorySink(redacted),
		memorySink(redacted.filter(atLeast("warn"))),
	];

	// When: two records with secrets are logged
	logger.log({
		level: "info",
		message: "login",
		fields: { user: "ada", password: "hunter2" },
	});
	logger.log({
		level: "warn",
		message: "token reused",
		fields: { token: "t" },
	});

	// Then: each record was redacted once, and no sink saw a secret
	assertEquals(runs, 2, "redaction should run once per record, not per sink");

	assertEquals(
		sinks.map((sink) => sink.records.map(({ fields }) => fields)),
		[
			[{ user: "ada", password: REDACTED }, { token: REDACTED }],
			[{ user: "ada", password: REDACTED }, { token: REDACTED }],
			[{ token: REDACTED }],
		],
		"every sink should see the redacted fields only",
	);
});

Deno.test("sampling keeps one debug record in three, and every record above debug", () => {
	// Given: a sink that samples debug records
	const records = channel<LogRecord>({ panics: definePanicRuntime() });
	const logger = createLogger({
		sender: records.sender,
		clock: new VirtualScheduler(),
	});
	const sampled = memorySink(records.receiver.filter(sampleDebug(3)));

	// When: a loop logs seven debug records, with an error after the fourth
	for (let i = 1; i <= 7; i += 1) {
		logger.log({ level: "debug", message: `tick ${i}` });
		if (i === 4) logger.log({ level: "error", message: "tick failed" });
	}

	// Then: ticks 1, 4 and 7 passed, and the error, which isn't sampled
	assertEquals(
		sampled.records.map(headline),
		["debug tick 1", "debug tick 4", "error tick failed", "debug tick 7"],
		"one debug record in three should pass, and the error always",
	);
});

Deno.test("once the stream has closed, a logger's call is refused and says so", () => {
	// Given: a logger and a sink, and an app that shuts its stream down
	const records = channel<LogRecord>({ panics: definePanicRuntime() });
	const logger = createLogger({
		sender: records.sender,
		clock: new VirtualScheduler(),
	});
	const memory = memorySink(records.receiver);
	records.sender.close();

	// When: a late callback logs through a child logger
	const late = logger.child({ job: "cleanup" }).log({
		level: "info",
		message: "done",
	});

	// Then: the call was refused, closed by the sender, and nothing reached
	// the sink, which had already ended
	assert(
		late.isErrAnd((ending) => ending.isClosedAnd(({ by }) => by === "sender")),
		"a late call should be refused, closed by the sender",
	);

	assert(memory.ended(), "the sink should have heard the end");

	assertEquals(memory.records, [], "the sink should hear no late record");
});
