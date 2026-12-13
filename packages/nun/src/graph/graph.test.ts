/**
 * nun's event graph from main: each view's `meta.node()`, the one handle of
 * its node, on a receiver, a sender (a channel's, a self-built one and a
 * derived one) and an operator's sink, listing main `Listener`s.
 */

import { definePanicRuntime } from "@sekhmet/panic";
import { assert, assertEquals, assertStrictEquals, fail } from "@std/assert";
import { channel } from "@/src/channel/channel.ts";
import { Listener } from "@/src/listener/main/mod.ts";
import { type OperatorSink, operator } from "@/src/receiver/main/operator.ts";
import { Sender } from "@/src/sender/main/mod.ts";

Deno.test("a main receiver's node lists main Listeners", () => {
	// Given: a channel read by a map and a subscription
	const { receiver } = channel<number>({ panics: definePanicRuntime() });
	const doubled = receiver.map((n) => n * 2);
	receiver.subscribe(() => {});

	// When: the channel's listeners are read
	const listeners = receiver.meta.node().listeners();

	// Then: they are main Listeners: the map's operator, then the subscriber
	assert(
		listeners.every((listener) => listener instanceof Listener),
		"each listener should be a main Listener",
	);

	assertEquals(
		listeners.map((listener) => listener.isOperator()),
		[true, false],
		"the map should come first, then the subscriber",
	);

	assertStrictEquals(
		listeners[0]?.unwrapOperator().node,
		doubled.meta.node(),
		"the operator should feed the map's node",
	);
});

Deno.test("a sender's node is the one it delivers into", () => {
	// Given: a channel, a sender built over it, and senders derived from it
	const panics = definePanicRuntime();
	const inner = channel<number>({ panics });
	const lengths = new Sender<string>({
		deliver: (signal) => {
			if (signal.isNext()) return inner.sender.send(signal.unwrap().length);
			return inner.sender.done();
		},
		audience: inner.receiver.meta.audience(),
		panics,
	});
	const other = channel<number>({ panics });

	// When: each sender's node is read
	const node = inner.receiver.meta.node();

	// Then: every one hands out the channel's handle
	assertStrictEquals(
		inner.sender.meta.node(),
		node,
		"a channel's sender should hand out its receiver's node",
	);

	assertStrictEquals(
		lengths.meta.node(),
		node,
		"a self-built sender should hand out the node its audience counts",
	);

	assertStrictEquals(
		inner.sender.preprocess((word: string) => word.length).meta.node(),
		node,
		"a derived sender should hand out its origin's node",
	);

	assertStrictEquals(
		inner.sender.fanOut([other.sender]).meta.node(),
		node,
		"a fan-out should hand out its origin's node, not its targets'",
	);
});

Deno.test("an operator's sink hands out its output's node", () => {
	// Given: an operator that keeps its sink
	const { receiver } = channel<number>({ panics: definePanicRuntime() });
	let sink: OperatorSink<number, unknown> | undefined;
	const passed = operator({
		source: receiver,
		start: (given: OperatorSink<number, unknown>) => {
			sink = given;
			return { observer: () => {} };
		},
	});

	// When: the sink's node is read
	const node = (sink ?? fail("start should have run")).meta.node();

	// Then: it is the output's, which reads the channel
	assertStrictEquals(
		node,
		passed.meta.node(),
		"the sink should hand out its output's node",
	);

	assertEquals(
		node.sources(),
		[receiver.meta.node()],
		"the output should read the channel",
	);
});
