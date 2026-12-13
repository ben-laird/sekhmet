/**
 * nun's event graph from main: each view's `meta.node()`, the one handle of
 * its node, on a receiver and an operator's sink (a sender is no node),
 * listing main `Listener`s, each
 * carrying its label; and `snapshot`, the graph around some nodes as
 * plain data, numbered in walk order.
 */

import { definePanicRuntime, Panic } from "@sekhmet/panic";
import {
	assert,
	assertEquals,
	assertStrictEquals,
	assertThrows,
	fail,
} from "@std/assert";
import { channel } from "@/src/channel/channel.ts";
import { Listener } from "@/src/listener/main/mod.ts";
import { type OperatorSink, operator } from "@/src/receiver/main/operator.ts";
import type { Receiver } from "@/src/receiver/main/receiver.ts";
import { Sender } from "@/src/sender/main/mod.ts";
import { snapshot } from "./mod.ts";

/** The label of a channel in these tests. */
const PRICES = "prices";

/** The label of an operator of one's own in these tests. */
const PASSED = "passed";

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

Deno.test("no main sender's meta offers a node", () => {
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
	const senders = [
		inner.sender,
		lengths,
		inner.sender.preprocess((word: string) => word.length),
		inner.sender.filter((n) => n > 0),
		inner.sender.fanOut([other.sender]),
	];

	// When: each sender's meta is read, and a node asked of one, which the types refuse
	const offered = senders.map((sender) => Object.keys(sender.meta));
	const asked = (): unknown => {
		// @ts-expect-error: a sender is no node in the event graph
		return inner.sender.meta.node();
	};

	// Then: each meta offers its audience alone, and the channel's node is its receiver's
	assertEquals(
		offered,
		senders.map(() => ["audience"]),
		"a sender's meta should offer its audience and no node",
	);

	assertEquals(
		typeof asked,
		"function",
		"asking for a sender's node should not compile, so it is never called",
	);

	assertEquals(
		inner.receiver.meta.node().listeners().length,
		inner.receiver.meta.audience().observers(),
		"the channel's node, reached through its receiver, should list what it counts",
	);
});

Deno.test("a main channel and operator carry the label they were given", () => {
	// Given: a named main channel, mapped and passed through a named operator
	const { receiver } = channel<number>({
		panics: definePanicRuntime(),
		label: PRICES,
	});
	const passed = operator({
		source: receiver.map((n) => n * 2),
		label: PASSED,
		start: () => {
			return { observer: () => {} };
		},
	});

	// When: the chain is walked up from the operator
	const node = passed.meta.node();
	const mapped = node.sources()[0];
	const labels = [node.label, mapped?.label, mapped?.sources()[0]?.label];

	// Then: it reads each node's name, the map's built in
	assertEquals(
		labels,
		[PASSED, "map", PRICES],
		"each node should carry its label",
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

/** A diamond: a source read by a map and a filter, merged, with a subscriber. */
function diamond(): {
	readonly source: Receiver<number>;
	readonly merged: Receiver<number>;
} {
	const { receiver } = channel<number>({
		panics: definePanicRuntime(),
		label: PRICES,
	});
	const merged = receiver
		.map((n) => n * 2)
		.merge([receiver.filter(isPositive)]);
	merged.subscribe(() => {});
	return { source: receiver, merged };
}

/** Whether a number is above 0. */
function isPositive(n: number): boolean {
	return n > 0;
}

Deno.test("a diamond's snapshot has four nodes and four links, numbered in walk order", () => {
	// Given: a diamond
	const { source } = diamond();

	// When: it is walked down from its source
	const { nodes, links } = snapshot({
		from: [source.meta.node()],
		direction: "down",
	});

	// Then: the source, the map, the filter and the merge, linked as drawn
	assertEquals(
		nodes,
		[
			{ id: 0, label: PRICES, ended: false, observers: 2, subscribers: 0 },
			{ id: 1, label: "map", ended: false, observers: 1, subscribers: 0 },
			{ id: 2, label: "filter", ended: false, observers: 1, subscribers: 0 },
			{ id: 3, label: "merge", ended: false, observers: 1, subscribers: 1 },
		],
		"the nodes should be numbered in the order the walk reached them",
	);

	assertEquals(
		links,
		[
			{ from: 0, to: 1 },
			{ from: 0, to: 2 },
			{ from: 1, to: 3 },
			{ from: 2, to: 3 },
		],
		"each link should run from the node read to the node reading it",
	);
});

Deno.test("a snapshot walks up, and stops at its depth", () => {
	// Given: a diamond
	const { source, merged } = diamond();

	// When: it is walked up from the merge, and down one link from the source
	const up = snapshot({ from: [merged.meta.node()], direction: "up" });
	const near = snapshot({
		from: [source.meta.node()],
		direction: "down",
		depth: 1,
	});

	// Then: up numbers the merge first; one link down leaves the merge out
	assertEquals(
		up.nodes.map(({ label }) => label),
		["merge", "map", "filter", PRICES],
		"walking up should reach the merge's arms, then their source",
	);

	assertEquals(
		near.links,
		[
			{ from: 0, to: 1 },
			{ from: 0, to: 2 },
		],
		"a depth of 1 should keep only the links one step from the source",
	);

	assertThrows(
		() => snapshot({ from: [], direction: "both", depth: -1 }),
		Panic,
		"a depth of -1",
		"a negative depth should panic with nun/InvalidSnapshotDepth",
	);
});

Deno.test("after the merge closes, nothing links downstream of its arms", () => {
	// Given: a diamond
	const { source, merged } = diamond();

	// When: the merge closes, and the graph is walked down again
	merged.close();
	const { nodes, links } = snapshot({
		from: [source.meta.node()],
		direction: "down",
	});

	// Then: the arms remain, reading the source, but nothing reads them
	assertEquals(
		nodes.map(({ label, observers }) => [label, observers]),
		[
			[PRICES, 2],
			["map", 0],
			["filter", 0],
		],
		"the merge should be gone, and the arms should have no listeners",
	);

	assertEquals(
		links,
		[
			{ from: 0, to: 1 },
			{ from: 0, to: 2 },
		],
		"only the links into the arms should remain",
	);
});

Deno.test("a snapshot is plain data", () => {
	// Given: a diamond's snapshot both ways from the merge
	const { merged } = diamond();
	const taken = snapshot({ from: [merged.meta.node()], direction: "both" });

	// When: it is sent through JSON
	const copied: unknown = JSON.parse(JSON.stringify(taken));

	// Then: nothing was lost: it held only numbers, strings and booleans
	assertEquals(copied, taken, "a snapshot should survive JSON unchanged");
});
