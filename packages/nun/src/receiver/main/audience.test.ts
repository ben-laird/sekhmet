/**
 * Main's who's listening: a main receiver, sender and operator's sink each
 * have a `meta`, set once, whose `audience()` is built once per view; its
 * presence stream is a main receiver of main `Presence`s, ending with a
 * main `Ending`. `closeWhenUnobserved` is a method.
 */

import { definePanicRuntime } from "@sekhmet/panic";
import { Outcome } from "@sekhmet/panic/outcome";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import { channel } from "@/src/channel/channel.ts";
import { Ending } from "@/src/ending/main/mod.ts";
import { Presence } from "@/src/presence/main/mod.ts";
import { Sender } from "@/src/sender/main/mod.ts";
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
	const stream = receiver.meta.audience().presence();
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

Deno.test("a main receiver's and sender's audiences count what is attached", () => {
	// Given: a main receiver with a subscriber and an operator
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	receiver.subscribe(() => {});
	receiver.map((n) => n);

	// When: it is counted from both views
	const counts = [
		receiver.meta.audience().observers(),
		sender.meta.audience().observers(),
	];

	// Then: both count the same node
	assertEquals(counts, [2, 2], "both views should count the node's observers");
});

Deno.test("a main sender's presence hands out main Presences", () => {
	// Given: a main channel
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});

	// When: the sender's presence is recorded, and a subscriber joins
	const stream = sender.meta.audience().presence();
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
			const stream = sink.meta.audience().presence();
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

Deno.test("meta is the same object on every read, and its audience is built once", () => {
	// Given: a main channel, and a main operator recording its sink's meta
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const sinkReads: unknown[] = [];
	operator({
		source: receiver,
		start: (sink) => {
			sinkReads.push(sink.meta, sink.meta, sink.meta.audience());
			sinkReads.push(sink.meta.audience());
			return { observer: () => {} };
		},
	});

	// When: each view's meta and audience are read twice
	const receiverReads = [receiver.meta, receiver.meta];
	const senderReads = [sender.meta, sender.meta];

	// Then: each view hands out one meta, and one audience from it
	assertStrictEquals(
		receiverReads[0],
		receiverReads[1],
		"a receiver should hand out the same meta on every read",
	);

	assertStrictEquals(
		receiver.meta.audience(),
		receiver.meta.audience(),
		"a receiver should hand out the same audience on every call",
	);

	assertStrictEquals(
		senderReads[0],
		senderReads[1],
		"a sender should hand out the same meta on every read",
	);

	assertStrictEquals(
		sender.meta.audience(),
		sender.meta.audience(),
		"a sender should hand out the same audience on every call",
	);

	assertStrictEquals(
		sinkReads[0],
		sinkReads[1],
		"a sink should hand out the same meta on every read",
	);

	assertStrictEquals(
		sinkReads[2],
		sinkReads[3],
		"a sink should hand out the same audience on every call",
	);
});

Deno.test("a self-built main sender forwards a main receiver's meta.audience()", () => {
	// Given: a main channel, and a main sender of words over your own
	// deliver, which sends their lengths into it, forwarding its receiver's audience
	const panics = definePanicRuntime();
	const inner = channel<number>({ panics });
	const words = new Sender<string>({
		deliver: (signal) => {
			if (signal.isNext()) return inner.sender.send(signal.unwrap().length);
			return inner.sender.done();
		},
		audience: inner.receiver.meta.audience(),
		panics,
	});
	const events = eventsOf(words.meta.audience().presence());

	// When: a subscriber joins the inner receiver
	inner.receiver.subscribe(() => {});

	// Then: the sender's audience is the receiver's, counting the join in
	// main Presences
	assertStrictEquals(
		words.meta.audience(),
		inner.receiver.meta.audience(),
		"the sender's audience should be the one it was built with",
	);

	assertEquals(
		words.meta.audience().observers(),
		1,
		"the sender should count the receiver's subscriber",
	);

	assertEquals(
		events.map((event) => event instanceof Presence && event.count()),
		[0, 1],
		"the sender should hear main Presences of the receiver's joins",
	);
});
