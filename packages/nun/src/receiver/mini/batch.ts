/**
 * Grouping values: `batch`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { issue } from "@sekhmet/issue/issue/mini/core";
import { raiseToPanic } from "@sekhmet/issue/issue/mini/raise";
import { describeThrown } from "@sekhmet/panic/mini/describe";
import type { Cancel, Scheduler } from "@/src/scheduler/scheduler.ts";
import type { Subscription } from "@/src/subscription/mini/subscription.ts";
import { type Receiver, subscribe } from "./core.ts";
import { operator } from "./operator.ts";

/** A batch's bounds besides time: how many values, and who may ask for a flush. */
export interface BatchBounds {
	/**
	 * Flushes a batch once it holds this many values: a whole number, at
	 * least 1. Leave it out for batches of any size.
	 */
	readonly size?: number;
	/**
	 * Flushes the batch whenever it sends a value, whatever the value: a
	 * force-flush request. A request with nothing held sends nothing. Its
	 * end is ignored; `batch` stops hearing it when the output ends or
	 * closes.
	 */
	readonly flushes?: Receiver<unknown, unknown>;
}

/** A batch that may wait only so long, on a scheduler's clock. */
export interface BatchTimer {
	/**
	 * Flushes a batch once its first value has waited this many
	 * milliseconds: finite and not negative.
	 */
	readonly wait: number;
	/** The clock and timers it waits on. */
	readonly scheduler: Scheduler;
}

/** A batch with no time bound, so no scheduler. */
export interface NoBatchTimer {
	/** No time bound. */
	readonly wait?: undefined;
	/** No scheduler without a `wait`. */
	readonly scheduler?: undefined;
}

/**
 * When {@linkcode batch} flushes: once a batch holds `size` values, once
 * its first value has waited `wait` on `scheduler`'s clock, whenever
 * `flushes` sends, and always at the end. Each bound is optional, and a
 * `wait` comes with its `scheduler`.
 */
export type BatchOptions = BatchBounds & (BatchTimer | NoBatchTimer);

/** The facts of a `nun/InvalidBatchSize` issue: the size given. */
interface InvalidBatchSizeInfo {
	readonly size: number;
}

/** The facts of a `nun/InvalidBatchWait` issue: the wait given. */
interface InvalidBatchWaitInfo {
	readonly wait: number;
}

/** Panics with `nun/InvalidBatchSize` unless `size` is absent or a whole number of at least 1. */
function checkSize(size: number | undefined): void {
	if (size === undefined || (Number.isInteger(size) && size >= 1)) {
		return;
	}
	raiseToPanic(
		issue<InvalidBatchSizeInfo>({
			value: { size },
			code: "nun/InvalidBatchSize",
			message: "A batch's size must be a whole number of at least 1.",
		}),
		{ message: `batch got a size of ${describeThrown(size)}` },
	);
}

/** The time bound in `options`, checked: `nun/InvalidBatchWait` unless finite and not negative. */
function timerOf(options: BatchOptions): BatchTimer | undefined {
	if (options.wait === undefined) {
		return undefined;
	}
	const { wait, scheduler } = options;
	if (!(Number.isFinite(wait) && wait >= 0)) {
		raiseToPanic(
			issue<InvalidBatchWaitInfo>({
				value: { wait },
				code: "nun/InvalidBatchWait",
				message: "A batch's wait must be a finite, non-negative number.",
			}),
			{ message: `batch got a wait of ${describeThrown(wait)}` },
		);
	}
	return { wait, scheduler };
}

/** Subscribes `flush` to each value of `flushes`, if given, ignoring its end. */
function hearFlushes({
	flushes,
	flush,
}: {
	readonly flushes: Receiver<unknown, unknown> | undefined;
	readonly flush: () => void;
}): Subscription<unknown> | undefined {
	if (flushes === undefined) {
		return undefined;
	}
	return subscribe(flushes, (signal) => {
		match(signal)({ Next: () => flush(), Ended: () => undefined });
	});
}

/**
 * Groups values into batches, sending each as an array: a batch flushes
 * once it holds `size` values, once its first value has waited `wait` on
 * `scheduler`'s clock, whenever `flushes` sends (a force-flush request),
 * and at the end, just before the end passes. Reach for it where each send
 * costs more than each value: shipping logs or telemetry to a collector,
 * writing rows to a database, rendering a burst of updates once.
 *
 * - **Every bound is optional.** With `size` alone, batches are full or
 *   last; with `wait` alone, a batch is what arrived within `wait` of its
 *   first value; with neither, a batch is what arrived between flush
 *   requests. With no bound at all, the one batch is everything, sent at
 *   the end.
 * - **The timer starts at a batch's first value**, not at the last flush,
 *   so a quiet stream schedules nothing; any flush cancels it.
 * - **A batch is never empty:** a flush with nothing held sends nothing.
 * - **The end flushes first.** Whatever is held passes as a last batch,
 *   then the end, whatever it is: `Done`, `Closed({ by })`, `failFast`'s
 *   `Err`, or `Panicked`. The values held arrived before the end, so none
 *   is dropped. Closing the output itself drops what it holds, since
 *   nobody is listening.
 *
 * Closing the output, or its end, cancels the timer and stops it hearing
 * `self` and `flushes`; neither is closed. A `size` that is not a whole
 * number of at least 1 panics with `nun/InvalidBatchSize`, and a `wait`
 * that is negative or not finite with `nun/InvalidBatchWait`, both when
 * `batch` is called.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @param self The receiver
 * @param options When a batch flushes: on `size`, after `wait` on
 *   `scheduler`'s clock, and when `flushes` sends
 * @returns A receiver of the batches, each a non-empty array in arrival
 *   order, with `self`'s end
 *
 * @example Full batches, and the rest at the end
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { batch, channel, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const heard: number[][] = [];
 * subscribe(batch(receiver, { size: 2 }), (signal) => {
 * 	match(signal)({
 * 		Next: (rows) => void heard.push([...rows]),
 * 		Ended: () => undefined,
 * 	});
 * });
 *
 * for (const n of [1, 2, 3, 4, 5]) sender.send(n);
 * sender.done();
 * assertEquals(heard, [[1, 2], [3, 4], [5]]);
 * ```
 *
 * @example A size, a wait and a force-flush, as a log shipper uses them
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { batch, channel, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { VirtualScheduler } from "@sekhmet/nun/scheduler";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const scheduler = new VirtualScheduler();
 * const panics = definePanicRuntime();
 * const logs = channel<string>({ panics });
 * const flushNow = channel<"flush">({ panics });
 * const shipped: string[] = [];
 * const batches = batch(logs.receiver, {
 * 	size: 3,
 * 	wait: 100,
 * 	scheduler,
 * 	flushes: flushNow.receiver,
 * });
 * subscribe(batches, (signal) => {
 * 	match(signal)({
 * 		Next: (lines) => void shipped.push(`${lines.join("+")}@${scheduler.now()}`),
 * 		Ended: () => undefined,
 * 	});
 * });
 *
 * for (const [delay, line] of [[0, "a"], [10, "b"], [20, "c"], [30, "d"], [200, "e"]] as const) {
 * 	scheduler.schedule({ work: () => void logs.sender.send(line), delay });
 * }
 * scheduler.schedule({ work: () => void flushNow.sender.send("flush"), delay: 210 });
 * scheduler.run();
 * // a+b+c filled up; d waited 100 from 30; e was asked for at 210
 * assertEquals(shipped, ["a+b+c@20", "d@130", "e@210"]);
 * ```
 */
export function batch<T, R>(
	self: Receiver<T, R>,
	options: BatchOptions,
): Receiver<readonly T[], R> {
	const { size, flushes } = options;
	checkSize(size);
	const timer = timerOf(options);
	return operator<T, R, readonly T[]>({
		source: self,
		label: "batch",
		start: (sink) => {
			let held: T[] = [];
			let cancelWait: Cancel | undefined;
			const flush = (): void => {
				cancelWait?.();
				cancelWait = undefined;
				if (held.length === 0) {
					return;
				}
				const full = held;
				held = [];
				sink.send(full);
			};
			// Subscribed last: a throw before it leaves nothing to release
			const requests = hearFlushes({ flushes, flush });
			return {
				observer: (signal) => {
					match(signal)({
						Next: (value) => {
							held.push(value);
							if (size !== undefined && held.length >= size) {
								flush();
								return;
							}
							if (timer !== undefined) {
								cancelWait ??= timer.scheduler.schedule({
									work: flush,
									delay: timer.wait,
								});
							}
						},
						Ended: (outcome) => {
							flush();
							sink.forward(outcome);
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
}
