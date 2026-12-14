/**
 * Writing your own combinators, applied with `through`. A combinator is a
 * function from a receiver to a receiver. One that only keeps state
 * between values is built from `map` or `filter` with a closure, and
 * inherits their handling of every end; the commonest, dropping repeats,
 * is built in as `distinct`. One that must send at a different
 * moment than it hears (here, the rest of a batch when the source ends) is
 * an `operator`: it hears the source's signals and sends through a sink,
 * which ends the output on the operator's own terms (`end`) or passes the
 * source's end on unchanged, a panic included (`forward`).
 * It runs under the source's panic runtime, and closing the output closes
 * with the closer the view was built with.
 *
 * Exercises `@sekhmet/nun`'s `through`, `map`, `distinct` and `operator`.
 */

import * as core from "@sekhmet/enum/core/mini";
import {
	channel,
	operator,
	type Receiver,
	type Scheduler,
	VirtualScheduler,
} from "@sekhmet/nun";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

/** Emits the running total of the values so far. */
function runningTotal(source: Receiver<number>): Receiver<number> {
	let total = 0;
	return source.map((value) => {
		total += value;
		return total;
	});
}

/**
 * Groups values into batches of `size`, sending what is left when the
 * source finishes or closes, then passing its end on. A panic drops the
 * batch.
 */
function batches<T>({
	size,
}: {
	readonly size: number;
}): (source: Receiver<T>) => Receiver<readonly T[]> {
	return (source) => {
		return operator({
			source,
			start: (sink) => {
				let batch: T[] = [];
				const flush = (): void => {
					if (batch.length > 0) {
						sink.send(batch);
						batch = [];
					}
				};
				return {
					observer: (signal) => {
						core.match(signal)({
							Next: (value) => {
								batch.push(value);
								if (batch.length === size) {
									flush();
								}
							},
							Ended: (outcome) => {
								if (outcome.isOk()) {
									flush();
								}
								sink.forward(outcome);
							},
						});
					},
				};
			},
		});
	};
}

/**
 * Sends each value `delay` later, on the scheduler's clock, and passes the
 * source's end on at once. Its `release` cancels the timers still pending,
 * and runs on the output's end as well as its close, so a value still
 * waiting when the source ends is dropped, its timer canceled.
 */
function delayEach<T>({
	delay,
	scheduler,
	fired,
}: {
	readonly delay: number;
	readonly scheduler: Scheduler;
	readonly fired: T[];
}): (source: Receiver<T>) => Receiver<T> {
	return (source) => {
		return operator({
			source,
			start: (sink) => {
				const pending = new Set<() => boolean>();
				return {
					observer: (signal) => {
						core.match(signal)({
							Next: (value) => {
								const cancel = scheduler.schedule({
									work: () => {
										pending.delete(cancel);
										fired.push(value);
										sink.send(value);
									},
									delay,
								});
								pending.add(cancel);
							},
							Ended: sink.forward,
						});
					},
					release: () => {
						for (const cancel of pending) cancel();
						pending.clear();
					},
				};
			},
		});
	};
}

/** Records every signal a receiver delivers, values as JSON. */
function record<T>(receiver: Receiver<T>): string[] {
	const heard: string[] = [];
	receiver.subscribe((signal) => {
		heard.push(
			core.match(signal)({
				Next: (value) => JSON.stringify(value),
				Ended: (outcome) => {
					if (outcome.isPanicked()) {
						return "panicked";
					}
					return core.match(outcome.unwrap())({
						Done: () => "done",
						Closed: ({ by }) => `closed by ${by}`,
					});
				},
			}),
		);
	});
	return heard;
}

Deno.test("distinct is built in: only changes pass, compared as you say", () => {
	// Given: a stream of selected tabs, each click a fresh object, compared by id
	const tabs = channel<{ readonly id: string }>({
		panics: definePanicRuntime(),
	});
	const heard = record(
		tabs.receiver
			.distinct({ equals: (previous, next) => previous.id === next.id })
			.map((tab) => tab.id),
	);

	// When: the user clicks home, home, settings, settings, home
	for (const id of ["home", "home", "settings", "settings", "home"]) {
		tabs.sender.send({ id });
	}

	// Then: only the changes came through
	assertEquals(
		heard,
		['"home"', '"settings"', '"home"'],
		"each run of equal tabs should come through once",
	);
});

Deno.test("each receiver a combinator is applied to keeps its own state", () => {
	// Given: one stream of deposits, and two running totals over it, the
	// second applied after the first deposit
	const deposits = channel<number>({ panics: definePanicRuntime() });
	const early = record(deposits.receiver.through(runningTotal));
	deposits.sender.send(10);
	const late = record(deposits.receiver.through(runningTotal));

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

Deno.test("an operator sends its last partial batch before the end", () => {
	// Given: a stream of uploads batched in threes
	const panics = definePanicRuntime();
	const uploads = channel<string>({ panics });
	const heard = record(uploads.receiver.through(batches({ size: 3 })));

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

Deno.test("an operator forwards the source's end as it is, its closer included", () => {
	// Given: a stream of uploads batched in threes
	const panics = definePanicRuntime();
	const uploads = channel<string>({ panics });
	const heard = record(uploads.receiver.through(batches({ size: 3 })));

	// When: one file is uploaded, then the receiving side closes the source
	uploads.sender.send("a");
	uploads.receiver.close();

	// Then: the partial batch, then the source's own close, by receiver
	assertEquals(
		heard,
		['["a"]', "closed by receiver"],
		"the operator should forward the source's closer",
	);
});

Deno.test("an operator forwards a panic upstream as a panic", () => {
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
	const heard = record(parsed.through(batches({ size: 3 })));

	// When: a good line, then a bad one
	lines.sender.send("1");
	lines.sender.send("x");

	// Then: the waiting batch was dropped, as on any panic, and the batched
	// view ended with the Panicked `map` itself ended with
	assertEquals(
		heard,
		["panicked"],
		"the operator's sink should end with the panic",
	);
});

Deno.test("closing an operator's output stops it hearing its source", () => {
	// Given: a source with one other listener, and a batched view of it
	const panics = definePanicRuntime();
	const uploads = channel<string>({ panics });
	const batched = uploads.receiver.through(batches({ size: 2 }));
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

Deno.test("an operator's release runs when its output ends, canceling its timers", () => {
	/** How long each value waits before it is sent on. */
	const DELAY_MS = 50;

	// Given: a delayed view of a stream, with its timers on a virtual clock
	const scheduler = new VirtualScheduler();
	const fired: number[] = [];
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const delayed = receiver.through(
		delayEach({ delay: DELAY_MS, scheduler, fired }),
	);
	const heard = record(delayed);

	// When: a value is sent, the stream ends before its delay is up, and
	// the clock runs on
	sender.send(1);
	sender.done();
	scheduler.run();

	// Then: the end came through at once, and the waiting value's timer was
	// canceled by the release, never firing
	assertEquals(heard, ["done"], "the end should pass on at once");

	assertEquals(fired, [], "the release should cancel the pending timer");
});
