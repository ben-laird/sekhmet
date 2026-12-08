/**
 * The async edge: a consumer reads a receiver with `for await`. The graph
 * itself stays synchronous; the iterator is the one place with a buffer,
 * holding what arrives between the loop's awaits. It yields every signal,
 * the terminal last, then finishes on its own; `break` unsubscribes it.
 * An iterator subscribes when it is made, so it hears only what is sent
 * from then on, except a terminal, which a late reader still hears.
 *
 * Exercises `@sekhmet/nun`'s `Receiver` as an async iterable, `iterate`,
 * and the `Signal` methods a loop body reads.
 */

import { channel, type Receiver, type Sender } from "@sekhmet/nun";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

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

/** Reads a receiver to its end, naming each signal as the loop sees it. */
async function tail(lines: Receiver<LogLine>): Promise<string[]> {
	const seen: string[] = [];
	for await (const signal of lines) {
		if (signal.isNext()) {
			seen.push(signal.unwrapNext().text);
		} else {
			seen.push(`end (${signal.isDone() ? "done" : "not done"})`);
		}
	}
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

Deno.test("a for await loop reads every line, then the terminal, then stops", async () => {
	// Given: a log channel and a tailer already reading it
	const log = channel<LogLine>({ panics: definePanicRuntime() });
	const tailed = tail(log.receiver);

	// When: a producer writes the lines asynchronously, then finishes
	await writeSlowly({ log: log.sender, lines: LINES });

	// Then: the loop saw each line, then the end, and returned by itself
	assertEquals(
		await tailed,
		["server started", "disk almost full", "request served", "end (done)"],
		"the loop should yield every value, the terminal last",
	);
});

Deno.test("a burst sent synchronously waits in the iterator's buffer", async () => {
	// Given: a log channel, and an iterator made before anything is sent
	const log = channel<LogLine>({ panics: definePanicRuntime() });
	const signals = log.receiver.iterate();

	// When: the whole log is written in one synchronous burst, and only then
	// does the loop start draining
	for (const line of LINES) {
		log.sender.send(line);
	}
	log.sender.done();
	const seen: string[] = [];
	for await (const signal of signals) {
		seen.push(signal.isNext() ? signal.unwrapNext().text : "end");
	}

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
	// the terminal, so its loop ends instead of hanging
	assertEquals(
		seen,
		["end (done)"],
		"a late loop should hear the terminal and nothing before it",
	);
});

Deno.test("breaking out of the loop unsubscribes it; other readers carry on", async () => {
	// Given: an alarm that stops at the first error, and a full tailer, both
	// reading the same log
	const log = channel<LogLine>({ panics: definePanicRuntime() });
	const firstError = (async () => {
		for await (const signal of log.receiver) {
			if (signal.isNextAnd((line) => line.level === "error")) {
				return signal.unwrapNext().text;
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
		["server started", "disk almost full", "request served", "end (done)"],
		"another reader should be untouched by the alarm's break",
	);
});
