/**
 * `batch`: groups values into non-empty arrays, flushed on a size, on a
 * timer from a batch's first value, on a flush request, and at the end,
 * just before it; closing the output cancels the timer and lets go of the
 * flush requests.
 */

import * as core from "@sekhmet/enum/core/mini";
import { Err, Ok, type Result } from "@sekhmet/enum/result/mini";
import { code, readIssue } from "@sekhmet/issue/issue/mini";
import { definePanicRuntime, Panic } from "@sekhmet/panic/mini";
import { assertEquals, assertThrows } from "@std/assert";
import { VirtualScheduler } from "@/src/scheduler/scheduler.ts";
import { audience } from "./audience.ts";
import { batch } from "./batch.ts";
import { channel } from "./channel.ts";
import { close, type Receiver, subscribe } from "./core.ts";
import { failFast } from "./fail-fast.ts";
import { map } from "./transform.ts";

/** How long a timed batch may wait, from its first value, in ms. */
const WAIT = 100;

/**
 * Subscribes to a receiver of batches, recording each as its values joined
 * by `+` and each end by its kind, stamped with the scheduler's time.
 */
function heardOf<T, R>({
	batches,
	scheduler,
}: {
	readonly batches: Receiver<readonly T[], R>;
	readonly scheduler: VirtualScheduler;
}): string[] {
	const heard: string[] = [];
	subscribe(batches, (signal) => {
		const what = core.match(signal)({
			Next: (values) => values.join("+"),
			Ended: () => "Ended",
		});
		heard.push(`${what}@${scheduler.now()}`);
	});
	return heard;
}

/** The code of the issue that caused a panic, if one did. */
function codeOf(panic: Panic<unknown>): string | undefined {
	const cause = readIssue(panic.cause);
	if (cause === undefined) {
		return undefined;
	}
	return code(cause);
}

/** Schedules `work` at `time` on the virtual clock. */
function at({
	scheduler,
	time,
	work,
}: {
	readonly scheduler: VirtualScheduler;
	readonly time: number;
	readonly work: () => void;
}): void {
	scheduler.schedule({ work, delay: time });
}

Deno.test("batch flushes each full batch, and the rest at the end", () => {
	// Given: batches of three
	const scheduler = new VirtualScheduler();
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const heard = heardOf({ batches: batch(receiver, { size: 3 }), scheduler });

	// When: seven values flow, then the stream is done
	for (const n of [1, 2, 3, 4, 5, 6, 7]) {
		sender.send(n);
	}
	sender.done();

	// Then: two full batches, then the rest just before the end
	assertEquals(
		heard,
		["1+2+3@0", "4+5+6@0", "7@0", "Ended@0"],
		"full batches should flush at once, and the rest before the end",
	);
});

Deno.test("a timed batch flushes once its first value has waited", () => {
	// Given: batches that wait WAIT from their first value
	const scheduler = new VirtualScheduler();
	const { sender, receiver } = channel<string>({
		panics: definePanicRuntime(),
	});
	const heard = heardOf({
		batches: batch(receiver, { wait: WAIT, scheduler }),
		scheduler,
	});

	// When: two values arrive close together, then one much later
	at({ scheduler, time: 0, work: () => void sender.send("a") });
	at({ scheduler, time: 30, work: () => void sender.send("b") });
	at({ scheduler, time: 250, work: () => void sender.send("c") });
	scheduler.run();

	// Then: each batch flushed WAIT after its own first value
	assertEquals(
		heard,
		["a+b@100", "c@350"],
		"each batch should flush WAIT after its first value",
	);
});

Deno.test("a quiet timed batch schedules nothing", () => {
	// Given: a timed batch that has heard nothing
	const scheduler = new VirtualScheduler();
	const { receiver } = channel<string>({ panics: definePanicRuntime() });

	// When: it is subscribed to
	heardOf({ batches: batch(receiver, { wait: WAIT, scheduler }), scheduler });

	// Then: no timer is pending
	assertEquals(
		scheduler.pending(),
		[],
		"the timer should start at a batch's first value",
	);
});

Deno.test("a full batch cancels its timer", () => {
	// Given: batches of two that also wait WAIT
	const scheduler = new VirtualScheduler();
	const { sender, receiver } = channel<string>({
		panics: definePanicRuntime(),
	});
	const heard = heardOf({
		batches: batch(receiver, { size: 2, wait: WAIT, scheduler }),
		scheduler,
	});

	// When: the batch fills before its wait is up
	sender.send("a");
	const whileWaiting = scheduler.pending();
	sender.send("b");

	// Then: it flushed on size, and its timer is gone
	assertEquals(heard, ["a+b@0"], "the full batch should flush at once");

	assertEquals(whileWaiting, [WAIT], "the first value should start the timer");

	assertEquals(scheduler.pending(), [], "the flush should cancel the timer");
});

Deno.test("a flush request flushes what is held, and an empty one sends nothing", () => {
	// Given: a batch with no bounds but flush requests
	const scheduler = new VirtualScheduler();
	const panics = definePanicRuntime();
	const { sender, receiver } = channel<string>({ panics });
	const requests = channel<"flush">({ panics });
	const heard = heardOf({
		batches: batch(receiver, { flushes: requests.receiver }),
		scheduler,
	});

	// When: two values, a request, then a request with nothing held
	sender.send("a");
	sender.send("b");
	requests.sender.send("flush");
	requests.sender.send("flush");

	// Then: one batch, and nothing for the empty request
	assertEquals(heard, ["a+b@0"], "an empty flush should send nothing");
});

Deno.test("the flush requests' end is ignored", () => {
	// Given: a batch of a stream and its flush requests
	const scheduler = new VirtualScheduler();
	const panics = definePanicRuntime();
	const { sender, receiver } = channel<string>({ panics });
	const requests = channel<"flush">({ panics });
	const heard = heardOf({
		batches: batch(receiver, { flushes: requests.receiver }),
		scheduler,
	});

	// When: the requests end, then the stream sends and ends
	requests.sender.done();
	sender.send("a");
	sender.done();

	// Then: the batch went on, and flushed at its own end
	assertEquals(
		heard,
		["a@0", "Ended@0"],
		"the requests ending should not end the batch",
	);
});

Deno.test("with no bounds, the one batch is everything, sent at the end", () => {
	// Given: a batch with no bounds
	const scheduler = new VirtualScheduler();
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const heard = heardOf({ batches: batch(receiver, {}), scheduler });

	// When: values flow, then the sender closes
	for (const n of [1, 2, 3]) {
		sender.send(n);
	}
	sender.close();

	// Then: one batch, just before the end
	assertEquals(
		heard,
		["1+2+3@0", "Ended@0"],
		"everything should flush as one batch at the end",
	);
});

Deno.test("an Err end flushes what is held before it passes", () => {
	// Given: a batch over a fail-fast view
	const scheduler = new VirtualScheduler();
	const { sender, receiver } = channel<Result<string, string>>({
		panics: definePanicRuntime(),
	});
	const heard = heardOf({
		batches: batch(failFast(receiver), { size: 10 }),
		scheduler,
	});

	// When: a value is held, then the source fails
	sender.send(Ok("kept"));
	sender.send(Err("offline"));

	// Then: the value held passed before the failure
	assertEquals(
		heard,
		["kept@0", "Ended@0"],
		"the values held should pass before an Err end",
	);
});

Deno.test("a panic upstream flushes what is held before it passes", () => {
	/** The value the mapping throws on. */
	const POISON = "boom";

	// Given: a quiet runtime, and a batch over a mapping that throws on POISON
	const scheduler = new VirtualScheduler();
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	const { sender, receiver } = channel<string>({ panics });
	const mapped = map(receiver, (text) => {
		if (text === POISON) throw new Error("bad value");
		return text;
	});
	const heard = heardOf({ batches: batch(mapped, { size: 10 }), scheduler });

	// When: a value is held, then the bug fires
	sender.send("kept");
	sender.send(POISON);

	// Then: the value held passed before the panic
	assertEquals(
		heard,
		["kept@0", "Ended@0"],
		"the values held should pass before a panic",
	);
});

Deno.test("closing the output cancels its timer and lets go of the flush requests", () => {
	// Given: a timed batch with flush requests, holding a value
	const scheduler = new VirtualScheduler();
	const panics = definePanicRuntime();
	const { sender, receiver } = channel<string>({ panics });
	const requests = channel<"flush">({ panics });
	const batches = batch(receiver, {
		wait: WAIT,
		scheduler,
		flushes: requests.receiver,
	});
	const heard = heardOf({ batches, scheduler });
	sender.send("dropped");
	const requestObservers = audience(requests.receiver).observers();

	// When: the output closes
	close(batches);

	// Then: it heard only the close, its timer is gone, and so is its
	// subscription to the requests
	assertEquals(heard, ["Ended@0"], "closing should drop what is held");

	assertEquals(scheduler.pending(), [], "closing should cancel the timer");

	assertEquals(
		requestObservers,
		1,
		"the batch should observe its flush requests while live",
	);

	assertEquals(
		audience(requests.receiver).observers(),
		0,
		"closing should stop it observing its flush requests",
	);
});

Deno.test("a size that is not a whole number of at least 1 panics when batch is called", () => {
	// Given: a receiver
	const { receiver } = channel<number>({ panics: definePanicRuntime() });

	// When: batch is called with each bad size

	// Then: each panics with a nun/InvalidBatchSize issue
	for (const size of [0, -1, 1.5, Number.NaN]) {
		const panic = assertThrows(
			() => batch(receiver, { size }),
			Panic,
			"size",
			"a bad size should panic",
		);

		assertEquals(
			codeOf(panic),
			"nun/InvalidBatchSize",
			"the panic should be caused by a nun/InvalidBatchSize issue",
		);
	}
});

Deno.test("a wait that is negative or not finite panics when batch is called", () => {
	// Given: a receiver and a scheduler
	const scheduler = new VirtualScheduler();
	const { receiver } = channel<number>({ panics: definePanicRuntime() });

	// When: batch is called with each bad wait

	// Then: each panics with a nun/InvalidBatchWait issue
	for (const wait of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
		const panic = assertThrows(
			() => batch(receiver, { wait, scheduler }),
			Panic,
			"wait",
			"a bad wait should panic",
		);

		assertEquals(
			codeOf(panic),
			"nun/InvalidBatchWait",
			"the panic should be caused by a nun/InvalidBatchWait issue",
		);
	}
});

Deno.test("a wait needs a scheduler, and a scheduler needs a wait", () => {
	// Given: a receiver and a scheduler
	const scheduler = new VirtualScheduler();
	const { receiver } = channel<number>({ panics: definePanicRuntime() });

	// When: batch is typed with half a timer
	const typed = (): void => {
		// @ts-expect-error: a wait without a scheduler has no clock
		batch(receiver, { wait: WAIT });
		// @ts-expect-error: a scheduler without a wait times nothing
		batch(receiver, { scheduler });
	};

	// Then: neither compiles, so the check never needs to run
	assertEquals(typeof typed, "function", "the half timers should not compile");
});
