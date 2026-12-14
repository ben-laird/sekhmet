/**
 * Virtual time for async code: a telemetry pipeline on a `VirtualScheduler`
 * whose consumers `await`. A synchronous `run()` drains every timer before
 * any continuation after an `await` runs, so it can't test them; the async
 * drives can. `runAsync()` lets each continuation run at the time it woke
 * and picks up the timers it schedules, and `advanceBy` and
 * `advanceByAsync` stop a collector that re-arms itself at the end of a
 * span, where `run()` would never finish.
 *
 * Exercises `@sekhmet/nun`'s `channel`, `debounce`, the async edge
 * (`for await`), and `VirtualScheduler`'s `run`, `runAsync`, `advanceBy`,
 * `advanceByAsync` and `pending`.
 */

import {
	channel,
	type Receiver,
	type Scheduler,
	type Sender,
	VirtualScheduler,
} from "@sekhmet/nun";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

/** How long the pipeline waits for the readings to go quiet, in ms. */
const QUIET_PERIOD = 40;

/** How often the collector samples, in ms. */
const SAMPLE_PERIOD = 30;

/** A reading and the time it was handled, as `value@time`. */
type Handled = `${number}@${number}`;

/** A channel of readings, under a fresh panic runtime. */
function readings(): {
	readonly sender: Sender<number>;
	readonly receiver: Receiver<number>;
} {
	return channel<number>({ panics: definePanicRuntime() });
}

/** Schedules each reading as a send at its time. */
function sendAt({
	sender,
	scheduler,
	sends,
}: {
	readonly sender: Sender<number>;
	readonly scheduler: Scheduler;
	readonly sends: readonly { readonly at: number; readonly value: number }[];
}): void {
	for (const { at, value } of sends) {
		scheduler.schedule({ work: () => void sender.send(value), delay: at });
	}
}

/**
 * Samples a gauge every period, forever, as a periodic collector does:
 * each sample re-arms the next.
 */
function collectEvery({
	sender,
	scheduler,
	sample,
}: {
	readonly sender: Sender<number>;
	readonly scheduler: Scheduler;
	readonly sample: () => number;
}): void {
	scheduler.schedule({
		work: () => {
			sender.send(sample());
			collectEvery({ sender, scheduler, sample });
		},
		delay: SAMPLE_PERIOD,
	});
}

/** Reads every value with `for await`, recording the time it handled each. */
async function consume({
	receiver,
	scheduler,
	handled,
}: {
	readonly receiver: Receiver<number>;
	readonly scheduler: Scheduler;
	readonly handled: Handled[];
}): Promise<void> {
	for await (const value of receiver) {
		handled.push(`${value}@${scheduler.now()}`);
	}
}

Deno.test("an async consumer reads the time each value arrived, under runAsync", async () => {
	// Given: readings at 0, 10 and 100, debounced, and a consumer that awaits each one
	const scheduler = new VirtualScheduler();
	const { sender, receiver } = readings();
	const handled: Handled[] = [];
	const done = consume({
		receiver: receiver.debounce({ delay: QUIET_PERIOD, scheduler }),
		scheduler,
		handled,
	});
	sendAt({
		sender,
		scheduler,
		sends: [
			{ at: 0, value: 1 },
			{ at: 10, value: 2 },
			{ at: 100, value: 3 },
		],
	});
	scheduler.schedule({ work: () => sender.close(), delay: 200 });

	// When: the timeline runs, letting the consumer's continuations run between timers
	await scheduler.runAsync();
	await done;

	// Then: it handled each burst's last reading when the burst went quiet
	assertEquals(
		handled,
		["2@50", "3@140"],
		"each value should be handled at the time it arrived",
	);
});

Deno.test("under run, the same consumer reads the end of the timeline for every value", async () => {
	// Given: the same readings and consumer
	const scheduler = new VirtualScheduler();
	const { sender, receiver } = readings();
	const handled: Handled[] = [];
	const done = consume({
		receiver: receiver.debounce({ delay: QUIET_PERIOD, scheduler }),
		scheduler,
		handled,
	});
	sendAt({
		sender,
		scheduler,
		sends: [
			{ at: 0, value: 1 },
			{ at: 10, value: 2 },
			{ at: 100, value: 3 },
		],
	});
	scheduler.schedule({ work: () => sender.close(), delay: 200 });

	// When: the timeline runs synchronously
	scheduler.run();
	await done;

	// Then: every continuation ran after run returned, so each read the last time
	assertEquals(
		handled,
		["2@200", "3@200"],
		"a synchronous run should finish before the consumer handles anything",
	);
});

Deno.test("a timer the consumer schedules after an await runs under runAsync", async () => {
	/** How long after a reading the exporter acknowledges it, in ms. */
	const ACK_DELAY = 5;

	// Given: an exporter that, on each reading, schedules its acknowledgement
	const scheduler = new VirtualScheduler();
	const { sender, receiver } = readings();
	const acked: Handled[] = [];
	const done = (async () => {
		for await (const value of receiver) {
			scheduler.schedule({
				work: () => void acked.push(`${value}@${scheduler.now()}`),
				delay: ACK_DELAY,
			});
		}
	})();
	sendAt({
		sender,
		scheduler,
		sends: [
			{ at: 10, value: 1 },
			{ at: 20, value: 2 },
		],
	});

	// When: the timeline runs asynchronously, then the readings end
	await scheduler.runAsync();
	sender.close();
	await done;

	// Then: every acknowledgement ran, each its delay after its reading
	assertEquals(
		acked,
		["1@15", "2@25"],
		"timers scheduled after an await should run",
	);
});

Deno.test("advanceBy samples a re-arming collector up to a time, and stops", () => {
	/** How far the clock moves. */
	const SPAN = 100;

	// Given: a collector that samples a gauge forever, and a listener
	const scheduler = new VirtualScheduler();
	const { sender, receiver } = readings();
	const heard: Handled[] = [];
	receiver.subscribe((signal) => {
		if (signal.isNext()) {
			heard.push(`${signal.unwrap()}@${scheduler.now()}`);
		}
	});
	let gauge = 0;
	collectEvery({ sender, scheduler, sample: () => ++gauge });

	// When: the clock moves by the span
	scheduler.advanceBy(SPAN);

	// Then: it sampled once per period in the span, and its next sample waits
	assertEquals(
		heard,
		["1@30", "2@60", "3@90"],
		"the collector should sample within the span only",
	);

	assertEquals(
		scheduler.pending(),
		[120],
		"the next sample should stay pending",
	);
});

Deno.test("advanceByAsync drives a collector and an async consumer together", async () => {
	/** How far the clock moves. */
	const SPAN = 100;

	// Given: a collector that samples forever, read by a consumer that awaits
	const scheduler = new VirtualScheduler();
	const { sender, receiver } = readings();
	const handled: Handled[] = [];
	const done = consume({ receiver, scheduler, handled });
	let gauge = 0;
	collectEvery({ sender, scheduler, sample: () => ++gauge });

	// When: the clock moves by the span, then the collector's sender closes
	await scheduler.advanceByAsync(SPAN);
	sender.close();
	await done;

	// Then: the consumer handled each sample at the time it was taken
	assertEquals(
		handled,
		["1@30", "2@60", "3@90"],
		"each sample should be handled at its own time, within the span",
	);
});
