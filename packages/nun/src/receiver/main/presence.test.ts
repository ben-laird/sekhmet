/**
 * Main's who's listening: a main view's `presence` is a main receiver of
 * main `Presence`s, ending with a main `Ending`, on a receiver, a sender
 * and an operator's sink; `observers` and `closeWhenUnobserved` are
 * methods.
 */

import { definePanicRuntime } from "@sekhmet/panic";
import { Outcome } from "@sekhmet/panic/outcome";
import { assert, assertEquals, assertInstanceOf } from "@std/assert";
import { channel } from "@/src/channel/channel.ts";
import { Ending } from "@/src/ending/main/mod.ts";
import { Presence } from "@/src/presence/main/mod.ts";
import { operator, Receiver } from "./mod.ts";

/** Records every presence event a main presence stream hands out. */
function eventsOf(stream: Receiver<Presence, Ending>): unknown[] {
	const events: unknown[] = [];
	stream.subscribe((signal) => {
		signal.inspect((event) => void events.push(event));
		const end = signal.ended();
		if (end.isSome()) events.push(end.unwrap());
	});
	return events;
}

Deno.test("a main receiver's presence hands out main Presences and ends with a main Ending", () => {
	// Given: a main channel, and its receiver's presence recorded
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const stream = receiver.presence();
	const events = eventsOf(stream);

	// When: a subscriber joins, then the stream ends
	receiver.subscribe(() => {});
	sender.done();

	// Then: every event is a main Presence, and the end a main Outcome of a
	// main Done
	assertInstanceOf(stream, Receiver, "presence should be a main Receiver");

	assertEquals(
		events.slice(0, 3).map((event) => event instanceof Presence),
		[true, true, true],
		"each event should be a main Presence",
	);

	const end = events[3];

	assert(end instanceof Outcome, "the end should be a main Outcome");

	assertEquals(
		end.isOkAnd((ending) => ending instanceof Ending && ending.isDone()),
		true,
		"the presence stream should end with a main Done",
	);
});

Deno.test("main observers counts what is attached", () => {
	// Given: a main receiver with a subscriber and an operator
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	receiver.subscribe(() => {});
	receiver.map((n) => n);

	// When: it is counted from both views
	const counts = [receiver.observers(), sender.observers()];

	// Then: both count the same node
	assertEquals(counts, [2, 2], "both views should count the node's observers");
});

Deno.test("a main sender's presence hands out main Presences", () => {
	// Given: a main channel
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});

	// When: the sender's presence is recorded, and a subscriber joins
	const stream = sender.presence();
	const events = eventsOf(stream);
	receiver.subscribe(() => {});

	// Then: it is main throughout, and heard the join
	assertInstanceOf(stream, Receiver, "presence should be a main Receiver");

	assertEquals(
		events.map((event) => event instanceof Presence && event.count()),
		[0, 1],
		"the sender should hear main Presences of the receiver's joins",
	);
});

Deno.test("a main operator's sink hands out a main presence stream", () => {
	// Given: a main operator recording what its sink's presence is
	const { receiver } = channel<number>({ panics: definePanicRuntime() });
	const kinds: boolean[] = [];
	const output = operator({
		source: receiver,
		start: (sink) => {
			const stream = sink.presence();
			kinds.push(stream instanceof Receiver);
			stream.subscribe((signal) => {
				signal.inspect((event) => void kinds.push(event instanceof Presence));
			});
			return { observer: () => {} };
		},
	});

	// When: a subscriber joins its output
	output.subscribe(() => {});

	// Then: the sink's stream was a main Receiver of main Presences
	assertEquals(
		kinds,
		[true, true, true],
		"a main sink's presence should be main throughout",
	);
});

Deno.test("main closeWhenUnobserved returns a main view that closes at 1 to 0", () => {
	// Given: a main view that closes when unobserved, with one subscriber
	const { receiver } = channel<number>({ panics: definePanicRuntime() });
	const shared = receiver.closeWhenUnobserved();
	const subscription = shared.subscribe(() => {});

	// When: its only subscriber closes
	subscription.close();

	// Then: it was a main Receiver, and it closed
	assertInstanceOf(shared, Receiver, "the view should be a main Receiver");

	assertEquals(
		shared.lifetime().phase().isEnded(),
		true,
		"the view should close when its last subscriber leaves",
	);
});
