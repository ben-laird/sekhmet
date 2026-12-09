/**
 * Who's listening: an operator that holds a timer pauses when nobody reads
 * its output, through its sink's presence stream. This is #315's L2: a log
 * batcher arming a flush timer per record kept arming them after its only
 * shipper had died, flushing to nobody. Pausing on `Left({ count: 0 })`
 * and resuming on `Joined` stops that, with the batcher's lifetime and the
 * data stream untouched.
 *
 * Exercises `@sekhmet/nun`'s `operator`, its sink's `meta.audience()` (its
 * `presence()` and `observers()`), and `VirtualScheduler`.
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

/** How long the batcher holds records before it flushes them. */
const FLUSH_DELAY = 50;

/** What the batcher did, counted. */
interface BatcherStats {
	/** Flush timers it armed. */
	timersArmed: number;
	/** Flushes it sent while nobody read its output. */
	flushesForNobody: number;
	/** Times its `release` ran. */
	released: number;
}

/**
 * Batches records, flushing each batch `FLUSH_DELAY` after its first
 * record. It hears its own output's presence: while nobody is listening it
 * cancels its timer and drops what it hears, and it resumes on `Joined`.
 */
function batcher({
	source,
	scheduler,
	stats,
}: {
	readonly source: Receiver<string>;
	readonly scheduler: Scheduler;
	readonly stats: BatcherStats;
}): Receiver<string[]> {
	return operator({
		source,
		start: (sink) => {
			let batch: string[] = [];
			let cancel: (() => void) | undefined;
			let paused = true;
			const { observers, presence } = sink.meta.audience();
			const flush = (): void => {
				cancel = undefined;
				if (observers() === 0) stats.flushesForNobody += 1;
				sink.send(batch);
				batch = [];
			};
			const listening = presence();
			listening.subscribe((signal) => {
				signal.inspect((presence) => {
					paused = presence.isLeftAnd(({ count }) => count === 0);
					if (paused) {
						cancel?.();
						cancel = undefined;
						batch = [];
					}
				});
			});
			return {
				observer: (signal) => {
					core.match(signal)({
						Next: (record) => {
							if (paused) return;
							batch.push(record);
							if (cancel === undefined) {
								stats.timersArmed += 1;
								cancel = scheduler.schedule({
									work: flush,
									delay: FLUSH_DELAY,
								});
							}
						},
						Ended: sink.forward,
					});
				},
				release: () => {
					stats.released += 1;
					cancel?.();
					listening.close();
				},
			};
		},
	});
}

Deno.test("a batcher pauses its timers once its only shipper dies, and resumes when one joins", () => {
	// Given: a batcher on virtual time, and a shipper that throws on its first batch
	const scheduler = new VirtualScheduler();
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	const { sender, receiver } = channel<string>({ panics });
	const stats: BatcherStats = {
		timersArmed: 0,
		flushesForNobody: 0,
		released: 0,
	};
	const batched = batcher({ source: receiver, scheduler, stats });
	const shipper = batched.subscribe(() => {
		throw new Error("collector down");
	});

	// When: a record is flushed to the shipper, which dies, then two more arrive
	sender.send("a");
	scheduler.run();
	sender.send("b");
	sender.send("c");
	scheduler.run();

	// Then: it armed one timer, flushed nothing to nobody, and is still alive
	assertEquals(
		shipper.status().isEnded(),
		true,
		"the shipper should have ended with its panic",
	);

	assertEquals(
		stats,
		{ timersArmed: 1, flushesForNobody: 0, released: 0 },
		"the batcher should arm no timer for nobody, and not be released",
	);

	// When: a new shipper joins, and a record arrives
	const shipped: string[][] = [];
	batched.subscribe((signal) => {
		signal.inspect((batch) => void shipped.push(batch));
	});
	sender.send("d");
	scheduler.run();

	// Then: the batcher resumed and shipped it
	assertEquals(shipped, [["d"]], "the batcher should resume for a new shipper");

	assertEquals(stats.timersArmed, 2, "the batcher should arm one more timer");
});
