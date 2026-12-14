/**
 * Timer-backed combinators written in userland with `operator`, played on
 * a `VirtualScheduler`. A scroll handler fires far more often than a page
 * wants to react, so `throttle` passes the first position of each window
 * and drops the rest; its window timer is released when the output ends
 * and when it closes, so no timer outlives the stream, as the scheduler's
 * `pending()` shows. A request that might hang gets a `timeout`, an
 * operator with a new end type: its output ends on its own terms with
 * `sink.end(Err(TimedOut))`, read as `Ok(Err(TimedOut))`, when the source
 * is too slow; it relays the source's own ends with `sink.forward`, and
 * `carry` says how they read in the new type. Its `start` arms the
 * deadline, so a deadline the scheduler refuses makes `start` throw, and
 * the output arrives already ended with `Panicked`.
 *
 * Exercises `@sekhmet/nun`'s `operator` (its sink's `send`, `end` and
 * `forward`, `release` and `carry`), `through` and `VirtualScheduler`'s
 * `pending`.
 */

import * as core from "@sekhmet/enum/core/mini";
import { Err, Ok, type Result } from "@sekhmet/enum/result";
import {
	type Cancel,
	channel,
	operator,
	type Receiver,
	type Scheduler,
	VirtualScheduler,
} from "@sekhmet/nun";
import { definePanicRuntime } from "@sekhmet/panic";
import { assert, assertEquals } from "@std/assert";

/** How long a throttle window lasts, in ms. */
const WINDOW_MS = 100;

/** How long a request may take before it times out, in ms. */
const DEADLINE_MS = 500;

/** Why a request gave up waiting. */
interface TimedOut {
	readonly afterMs: number;
}

/**
 * Passes the first value of each window and drops the rest until the
 * window closes; ends pass through at once.
 */
function throttle<T, R>({
	window,
	scheduler,
}: {
	readonly window: number;
	readonly scheduler: Scheduler;
}): (source: Receiver<T, R>) => Receiver<T, R> {
	return (source) => {
		return operator({
			source,
			start: (sink) => {
				let closeWindow: Cancel | undefined;
				return {
					observer: (signal) => {
						core.match(signal)({
							Next: (value) => {
								if (closeWindow !== undefined) return;
								sink.send(value);
								closeWindow = scheduler.schedule({
									work: () => {
										closeWindow = undefined;
									},
									delay: window,
								});
							},
							Ended: sink.forward,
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

/**
 * Ends the output with `Ok(Err(TimedOut))` unless the source ends first;
 * the source's own ends read as `Ok`.
 */
function timeout<T, R>({
	after,
	scheduler,
}: {
	readonly after: number;
	readonly scheduler: Scheduler;
}): (source: Receiver<T, R>) => Receiver<T, Result<R, TimedOut>> {
	return (source) => {
		return operator({
			source,
			carry: (end) => Ok<R, TimedOut>(end),
			start: (sink) => {
				const cancel = scheduler.schedule({
					work: () => {
						sink.end(Err<R, TimedOut>({ afterMs: after }));
					},
					delay: after,
				});
				return {
					observer: (signal) => {
						core.match(signal)({
							Next: sink.send,
							Ended: (end) => {
								sink.forward(end.map((ending) => Ok<R, TimedOut>(ending)));
							},
						});
					},
					release: () => void cancel(),
				};
			},
		});
	};
}

/** Records each value a receiver delivers, then a word for its end. */
function record<T>(receiver: Receiver<T, unknown>): string[] {
	const heard: string[] = [];
	receiver.subscribe((signal) => {
		heard.push(
			core.match(signal)({
				Next: (value) => String(value),
				Ended: (end) => (end.isPanicked() ? "panicked" : "ended"),
			}),
		);
	});
	return heard;
}

Deno.test("throttling a scroll handler passes the first position of each window", () => {
	// Given: scroll positions throttled to one per window, on virtual time
	const scheduler = new VirtualScheduler();
	const scroll = channel<number>({ panics: definePanicRuntime() });
	const heard = record(
		scroll.receiver.through(throttle({ window: WINDOW_MS, scheduler })),
	);

	// When: the page scrolls every 30ms for a while
	for (const [i, y] of [0, 40, 80, 120, 160, 200, 240].entries()) {
		scheduler.schedule({
			work: () => void scroll.sender.send(y),
			delay: i * 30,
		});
	}
	scheduler.run();

	// Then: one position per 100ms window passed: at 0ms and at 120ms
	assertEquals(heard, ["0", "160"], "each window should pass its first value");
});

Deno.test("a throttle's window timer is released when the stream ends", () => {
	// Given: a throttled scroll stream
	const scheduler = new VirtualScheduler();
	const scroll = channel<number>({ panics: definePanicRuntime() });
	const heard = record(
		scroll.receiver.through(throttle({ window: WINDOW_MS, scheduler })),
	);

	// When: one position opens a window, and the page unloads inside it
	scroll.sender.send(0);
	const opened = scheduler.pending();
	scroll.sender.done();

	// Then: the window's timer was waiting, and the end released it
	assertEquals(
		opened,
		[WINDOW_MS],
		"the first value should open a window that closes at 100ms",
	);

	assertEquals(
		scheduler.pending(),
		[],
		"the end should release the window's timer",
	);

	assertEquals(heard, ["0", "ended"], "the end should pass through at once");
});

Deno.test("a throttle's window timer is released when its output closes", () => {
	// Given: a throttled scroll stream
	const scheduler = new VirtualScheduler();
	const scroll = channel<number>({ panics: definePanicRuntime() });
	const throttled = scroll.receiver.through(
		throttle({ window: WINDOW_MS, scheduler }),
	);

	// When: one position opens a window, and the listener closes the
	// throttled view inside it
	scroll.sender.send(0);
	throttled.close();

	// Then: the close released the window's timer
	assertEquals(
		scheduler.pending(),
		[],
		"closing the output should release its timer",
	);
});

Deno.test("a request that answers in time ends with its own end, read as Ok", () => {
	// Given: a request with a deadline
	const scheduler = new VirtualScheduler();
	const response = channel<string>({ panics: definePanicRuntime() });
	const ends: string[] = [];
	response.receiver
		.through(timeout({ after: DEADLINE_MS, scheduler }))
		.subscribe((signal) => {
			if (signal.isNext()) return;
			ends.push(
				core.match(signal.unwrapEnded().unwrap())({
					Ok: (ending) => (ending.isDone() ? "answered" : "closed"),
					Err: ({ afterMs }) => `timed out after ${afterMs}ms`,
				}),
			);
		});
	// {}

	// When: the response finishes after 200ms
	scheduler.schedule({ work: () => void response.sender.done(), delay: 200 });
	scheduler.run();

	// Then: it ended Ok(Ok(Done)), and the deadline was released
	assertEquals(ends, ["answered"], "an answer in time should end as Ok");

	assertEquals(scheduler.pending(), [], "the deadline should be released");
});

Deno.test("a request that hangs ends with Ok(Err(TimedOut)) at its deadline", () => {
	// Given: a request with a deadline
	const scheduler = new VirtualScheduler();
	const response = channel<string>({ panics: definePanicRuntime() });
	const timed = response.receiver.through(
		timeout({ after: DEADLINE_MS, scheduler }),
	);
	const subscription = timed.subscribe(() => {});

	// When: the response never comes, and the clock runs out
	scheduler.run();
	const late = response.sender.send("too late");

	// Then: the timed view ended with the deadline's error; the source is
	// untouched, so the late send is still taken, by nobody
	assertEquals(
		subscription.status().unwrapEnded().unwrap().unwrapErr(),
		{ afterMs: DEADLINE_MS },
		"the timed view should end with TimedOut",
	);

	assert(late.isOk(), "the source itself should still take sends");
});

Deno.test("closing the timed view carries the source's close into the new end type", () => {
	// Given: a request with a deadline
	const scheduler = new VirtualScheduler();
	const response = channel<string>({ panics: definePanicRuntime() });
	const timed = response.receiver.through(
		timeout({ after: DEADLINE_MS, scheduler }),
	);
	const subscription = timed.subscribe(() => {});

	// When: the user cancels the request by closing the timed view
	timed.close();

	// Then: the view ended Ok(Ok(Closed by receiver)), through carry, and
	// the deadline was released
	assert(
		subscription.status().isEndedAnd((end) => {
			return end.isOkAnd((result) => {
				return result.isOkAnd((ending) => {
					return ending.isClosedAnd(({ by }) => by === "receiver");
				});
			});
		}),
		"the close should read as Ok(Ok(Closed by receiver))",
	);
	// {}

	assertEquals(
		scheduler.pending(),
		[],
		"the close should release the deadline",
	);
});

Deno.test("a deadline the scheduler refuses makes start throw: the view arrives ended", () => {
	// Given: a quiet runtime, and a deadline that is not a number
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	const scheduler = new VirtualScheduler();
	const response = channel<string>({ panics });

	// When: the timeout is applied
	const timed = response.receiver.through(
		timeout({ after: Number.NaN, scheduler }),
	);
	const heard = record(timed);

	// Then: start's throw ended the view with Panicked before anyone
	// subscribed, and a late subscriber hears that end
	assertEquals(heard, ["panicked"], "the view should arrive ended");
});
