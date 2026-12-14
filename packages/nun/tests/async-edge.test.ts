/**
 * The async edge: a consumer reads a receiver with `for await`. The graph
 * itself stays synchronous; the iterator is the one place with a buffer,
 * holding what arrives between the loop's awaits. It yields every value,
 * then finishes on its own, and holds the stream's end in `ended`; `break`
 * unsubscribes it. A panic rejects the loop, and a `failFast` stream's
 * `Err` rejects it only when the loop asks to (`rejectErr`). An iterator
 * subscribes when it is made, so it hears only what is sent from then on,
 * except the end, which a late reader still hears.
 *
 * Exercises `@sekhmet/nun`'s `Receiver` as an async iterable, `values`
 * with its `ended`, and `failFast`.
 */

import { Err, Ok, type Result } from "@sekhmet/enum/result";
import { channel, type Receiver, type Sender } from "@sekhmet/nun";
import { definePanicRuntime } from "@sekhmet/panic";
import { assert, assertEquals, assertRejects } from "@std/assert";

/** A line a log tailer reads. */
interface LogLine {
	readonly level: "info" | "error";
	readonly text: string;
}

/** The lines every scenario's producer writes, in order. */
const LINES: readonly LogLine[] = [
	{ level: "info", text: "server started" },
	{ level: "error", text: "disk almost full" },
	{ level: "info", text: "request served" },
];

/** Reads a receiver to its end: each line's text, then `"end"`. */
async function tail(lines: Receiver<LogLine>): Promise<string[]> {
	const seen: string[] = [];
	for await (const line of lines) {
		seen.push(line.text);
	}
	seen.push("end");
	return seen;
}

/** Writes each line on its own microtask, then finishes the stream. */
async function writeSlowly({
	log,
	lines,
}: {
	readonly log: Sender<LogLine>;
	readonly lines: readonly LogLine[];
}): Promise<void> {
	for (const line of lines) {
		await Promise.resolve();
		log.send(line);
	}
	log.done();
}

Deno.test("a for await loop reads every line, then the end, then stops", async () => {
	// Given: a log channel and a tailer already reading it
	const log = channel<LogLine>({ panics: definePanicRuntime() });
	const tailed = tail(log.receiver);

	// When: a producer writes the lines asynchronously, then finishes
	await writeSlowly({ log: log.sender, lines: LINES });

	// Then: the loop saw each line, then the end, and returned by itself
	assertEquals(
		await tailed,
		["server started", "disk almost full", "request served", "end"],
		"the loop should yield every value, the end last",
	);
});

Deno.test("a burst sent synchronously waits in the iterator's buffer", async () => {
	// Given: a log channel, and an iterator made before anything is sent
	const log = channel<LogLine>({ panics: definePanicRuntime() });
	const reader = log.receiver.values();

	// When: the whole log is written in one synchronous burst, and only then
	// does the loop start draining
	for (const line of LINES) {
		log.sender.send(line);
	}
	log.sender.done();
	const seen: string[] = [];
	for await (const line of reader) {
		seen.push(line.text);
	}
	seen.push("end");

	// Then: nothing was lost: the iterator buffered the burst
	assertEquals(
		seen,
		["server started", "disk almost full", "request served", "end"],
		"an iterator made before the burst should buffer all of it",
	);
});

Deno.test("a loop started after a synchronous burst hears only the end", async () => {
	// Given: a log channel whose producer has already written everything
	const log = channel<LogLine>({ panics: definePanicRuntime() });
	for (const line of LINES) {
		log.sender.send(line);
	}
	log.sender.done();

	// When: a tailer starts reading afterwards
	const seen = await tail(log.receiver);

	// Then: a receiver doesn't replay values, but a late reader still hears
	// the end, so its loop ends instead of hanging
	assertEquals(
		seen,
		["end"],
		"a late loop should hear the end and nothing before it",
	);
});

Deno.test("breaking out of the loop unsubscribes it; other readers carry on", async () => {
	// Given: an alarm that stops at the first error, and a full tailer, both
	// reading the same log
	const log = channel<LogLine>({ panics: definePanicRuntime() });
	const firstError = (async () => {
		for await (const line of log.receiver) {
			if (line.level === "error") {
				return line.text;
			}
		}
		return undefined;
	})();
	const tailed = tail(log.receiver);

	// When: the producer writes the whole log
	await writeSlowly({ log: log.sender, lines: LINES });

	// Then: the alarm returned at the error, and the tailer read on to the end
	assertEquals(
		await firstError,
		"disk almost full",
		"the alarm should stop at the first error",
	);

	assertEquals(
		await tailed,
		["server started", "disk almost full", "request served", "end"],
		"another reader should be untouched by the alarm's break",
	);
});

Deno.test("ended says how the stream ended once the loop finishes", async () => {
	// Given: a reader made before the producer writes
	const log = channel<LogLine>({ panics: definePanicRuntime() });
	const reader = log.receiver.values();

	// When: the producer writes the log and finishes, and the loop drains it
	await writeSlowly({ log: log.sender, lines: LINES });
	let count = 0;
	for await (const _line of reader) {
		count += 1;
	}
	const end = (await reader.ended.wait()).unwrap();

	// Then: the loop read every line, and ended holds the sender's Done
	assertEquals(count, LINES.length, "the loop should read every line");

	assert(end.isDone(), "ended should say the sender finished the stream");
});

Deno.test("a failing source: its Err finishes the loop, and rejectErr makes it reject", async () => {
	/** The error a failing source sends. */
	const LOST = "connection lost";

	// Given: two readers of a failFast feed, one of them asking for rejectErr
	const feed = channel<Result<LogLine, string>>({
		panics: definePanicRuntime(),
	});
	const lines = feed.receiver.failFast();
	const lenient = lines.values();
	const strict = lines.values({ rejectErr: true });

	// When: the feed sends a line, then an Err
	const [first] = LINES;

	assert(first !== undefined, "the log should have a first line");
	feed.sender.send(Ok(first));
	feed.sender.send(Err(LOST));

	// Then: the lenient loop finishes with the Err in ended; the strict one
	// rejects with the error after reading the line before it
	const seen: string[] = [];
	for await (const line of lenient) {
		seen.push(line.text);
	}

	assertEquals(
		seen,
		[first.text],
		"the loop should read the line before the Err",
	);

	assert(
		(await lenient.ended.wait()).isOkAnd((end) => end.isErr()),
		"ended should hold the Err",
	);

	const rejection = await assertRejects(async () => {
		for await (const _line of strict) {
			// The line before the Err is read, then the loop rejects.
		}
	}, "a rejectErr loop should reject");

	assertEquals(rejection, LOST, "it should reject with the error itself");
});

Deno.test("a panic in the graph rejects the loop, so it can't vanish unread", async () => {
	/** The text a buggy formatter can't handle. */
	const BAD = "disk almost full";

	// Given: a quiet runtime, and a formatter that throws on one line
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	const log = channel<LogLine>({ panics });
	const formatted = log.receiver.map((line) => {
		if (line.text === BAD) throw new Error("unformattable line");
		return line.text.toUpperCase();
	});
	const reader = formatted.values();

	// When: the producer writes the log
	await writeSlowly({ log: log.sender, lines: LINES });

	// Then: the loop read the first line, then rejected with the panic
	const seen: string[] = [];

	await assertRejects(async () => {
		for await (const text of reader) {
			seen.push(text);
		}
	}, "the loop should reject with the panic");

	assertEquals(seen, ["SERVER STARTED"], "the line before it should be read");

	assert(
		(await reader.ended.wait()).isPanicked(),
		"ended should hold the Panicked too",
	);
});
