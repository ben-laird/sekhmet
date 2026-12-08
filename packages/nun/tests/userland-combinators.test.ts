/**
 * Writing your own combinators, applied with `let`. A combinator is a
 * function from a receiver to a receiver. One that only keeps state
 * between values is built from `map` or `filter` with a closure, and
 * inherits their handling of every end. One that must send at a different
 * moment than it hears (here, the rest of a batch when the source ends)
 * builds its own channel and forwards each signal by hand, through the
 * `Sender` it holds. A sender ends only as a sender can: `done`, or
 * `close` by sender. It can't forge another view's closer, and it can't
 * send a panic.
 *
 * Exercises `@sekhmet/nun`'s `let`, `map`, `filter`, `channel`, and the
 * receiver's `lifetime` for cleanup.
 */

import { channel, type Receiver } from "@sekhmet/nun";
import { definePanicRuntime, type PanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

/** Drops each value equal to the one before it. */
function distinct<T>(source: Receiver<T>): Receiver<T> {
	let last: { readonly value: T } | undefined;
	return source.filter((value) => {
		const repeated = last !== undefined && Object.is(last.value, value);
		last = { value };
		return !repeated;
	});
	// {}
}

/** Emits the running total of the values so far. */
function runningTotal(source: Receiver<number>): Receiver<number> {
	let total = 0;
	return source.map((value) => {
		total += value;
		return total;
	});
	// {}
}

/**
 * Groups values into batches of `size`, sending what is left when the
 * source finishes or closes. It needs its own channel, so it needs a panic
 * runtime: a receiver doesn't hand out the one it runs under.
 */
function batches<T>({
	size,
	panics,
}: {
	readonly size: number;
	readonly panics: PanicRuntime;
}): (source: Receiver<T>) => Receiver<readonly T[]> {
	return (source) => {
		const out = channel<readonly T[]>({ panics });
		let batch: T[] = [];
		const flush = (): void => {
			if (batch.length > 0) {
				out.sender.send(batch);
				batch = [];
			}
		};
		const upstream = source.subscribe((signal) => {
			signal.match({
				Next: (value) => {
					batch.push(value);
					if (batch.length === size) {
						flush();
					}
				},
				Ended: (outcome) => {
					if (outcome.isOkAnd((end) => end.isDone())) {
						flush();
						out.sender.done();
						return;
					}
					// A close flushes; a panic drops the batch. Either way the
					// sender can only say it closed
					if (outcome.isOk()) {
						flush();
					}
					out.sender.close();
				},
			});
		});
		out.receiver.lifetime().defer(() => upstream.close());
		return out.receiver;
	};
}

/** Records every signal a receiver delivers, values as JSON. */
function record<T>(receiver: Receiver<T>): string[] {
	const heard: string[] = [];
	receiver.subscribe((signal) => {
		heard.push(
			signal.match({
				Next: (value) => JSON.stringify(value),
				Ended: (outcome) => {
					if (outcome.isPanicked()) {
						return "panicked";
					}
					return outcome.unwrap().match({
						Done: () => "done",
						Closed: ({ by }) => `closed by ${by}`,
					});
				},
			}),
		);
	});
	return heard;
}

Deno.test("a stateful filter drops repeated values", () => {
	// Given: a stream of selected tabs, with repeated clicks on the same tab
	const tabs = channel<string>({ panics: definePanicRuntime() });
	const heard = record(tabs.receiver.let(distinct));

	// When: the user clicks home, home, settings, settings, home
	for (const tab of ["home", "home", "settings", "settings", "home"]) {
		tabs.sender.send(tab);
	}

	// Then: only the changes came through
	assertEquals(
		heard,
		['"home"', '"settings"', '"home"'],
		"each run of equal values should come through once",
	);
});

Deno.test("each receiver a combinator is applied to keeps its own state", () => {
	// Given: one stream of deposits, and two running totals over it, the
	// second applied after the first deposit
	const deposits = channel<number>({ panics: definePanicRuntime() });
	const early = record(deposits.receiver.let(runningTotal));
	deposits.sender.send(10);
	const late = record(deposits.receiver.let(runningTotal));

	// When: two more deposits arrive
	deposits.sender.send(5);
	deposits.sender.send(1);

	// Then: each total counted from the deposits it heard
	assertEquals(
		early,
		["10", "15", "16"],
		"the early total should count all three",
	);

	assertEquals(late, ["5", "6"], "the late total should count from its start");
});

Deno.test("a hand-built combinator sends its last partial batch before the end", () => {
	// Given: a stream of uploads batched in threes
	const panics = definePanicRuntime();
	const uploads = channel<string>({ panics });
	const heard = record(uploads.receiver.let(batches({ size: 3, panics })));

	// When: five files are uploaded, then the stream finishes
	for (const file of ["a", "b", "c", "d", "e"]) {
		uploads.sender.send(file);
	}
	uploads.sender.done();

	// Then: one full batch, the partial one, then the end
	assertEquals(
		heard,
		['["a","b","c"]', '["d","e"]', "done"],
		"the partial batch should come before done",
	);
});

Deno.test("a hand-built combinator's close is its own: it can't forward the source's closer", () => {
	// Given: a stream of uploads batched in threes
	const panics = definePanicRuntime();
	const uploads = channel<string>({ panics });
	const heard = record(uploads.receiver.let(batches({ size: 3, panics })));

	// When: one file is uploaded, then the receiving side closes the source
	uploads.sender.send("a");
	uploads.receiver.close();

	// Then: the partial batch, then a close by the combinator's own sender:
	// a sender can't say a receiver closed it
	assertEquals(
		heard,
		['["a"]', "closed by sender"],
		"the combinator's sender should close as a sender",
	);
});

Deno.test("a hand-built combinator can't forward a panic as one", () => {
	// Given: a parser that throws on bad input, batched in threes
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	const lines = channel<string>({ panics });
	const parsed = lines.receiver.map((line): number => {
		const n = Number.parseInt(line, 10);
		if (Number.isNaN(n)) {
			throw new TypeError(`not a number: ${line}`);
		}
		return n;
	});
	// {}
	const heard = record(parsed.let(batches({ size: 3, panics })));

	// When: a good line, then a bad one
	lines.sender.send("1");
	lines.sender.send("x");

	// Then: the waiting batch was dropped, as on any panic, and the batched
	// view ended with a close where `map` itself ended with Panicked
	assertEquals(
		heard,
		["closed by sender"],
		"a sender has no way to send Panicked",
	);
});

Deno.test("closing a hand-built combinator's output stops it hearing its source", () => {
	// Given: a source with one other listener, and a batched view of it
	const panics = definePanicRuntime();
	const uploads = channel<string>({ panics });
	const batched = uploads.receiver.let(batches({ size: 2, panics }));
	const heard = record(batched);
	const direct = record(uploads.receiver);

	// When: the batched view is closed, then two files arrive
	batched.close();
	uploads.sender.send("a");
	uploads.sender.send("b");

	// Then: the batched view heard only its own close; the source flowed on
	assertEquals(
		heard,
		["closed by receiver"],
		"the closed view should hear nothing more",
	);

	assertEquals(
		direct,
		['"a"', '"b"'],
		"the source's other listener should hear both",
	);
});
