/**
 * A view's node in nun's event graph: `graphNode(view)`, one read-only
 * handle per node, whose `sources()` and `listeners()` follow the links an
 * operator makes and breaks (and the arms and inners `merge`,
 * `switchLatest` and `mergeAll` follow), and which is a representation of its node,
 * never a way in.
 */

import { isOk } from "@sekhmet/enum/result/mini";
import { definePanicRuntime } from "@sekhmet/panic/mini";
import { getStructParams } from "@sekhmet/primordials/struct";
import { assert, assertEquals, assertStrictEquals, fail } from "@std/assert";
import type { GraphNode } from "@/src/graph/graph.ts";
import { isOperator, isSubscriber } from "@/src/listener/mini/predicates.ts";
import { unwrapOperator } from "@/src/listener/mini/unwrap.ts";
import * as main from "@/src/receiver/main/mod.ts";
import { audience } from "./audience.ts";
import { channel } from "./channel.ts";
import { close, type Receiver, subscribe } from "./core.ts";
import { mergeAll, switchLatest } from "./flatten.ts";
import { graphNode } from "./graph-node.ts";
import { merge } from "./merge.ts";
import { type OperatorSink, operator } from "./operator.ts";
import { map } from "./transform.ts";

/** The members a handle has, and nothing more. */
const HANDLE_MEMBERS = ["ended", "listeners", "sources"];

/**
 * Walks everything reachable from a handle by its own properties and by
 * calling them, listeners' payloads included, and returns what kinds of
 * thing it met: each a `typeof`, or `"handle"` for another handle.
 */
function reachable(start: GraphNode): Set<string> {
	const met = new Set<string>();
	const seen = new Set<GraphNode>();
	const visit = (node: GraphNode): void => {
		if (seen.has(node)) return;
		seen.add(node);
		met.add("handle");
		for (const symbol of Object.getOwnPropertySymbols(node)) {
			met.add(`symbol:${String(symbol)}`);
		}
		for (const name of Object.getOwnPropertyNames(node)) {
			const member: unknown = Reflect.get(node, name);
			met.add(typeof member);
		}
		met.add(typeof node.ended());
		node.sources().forEach(visit);
		for (const listener of node.listeners()) {
			const [, payload] = getStructParams(listener).variant;
			if (payload === undefined) continue;
			for (const key of Reflect.ownKeys(payload))
				met.add(`payload:${String(key)}`);
			visit(payload.node);
		}
	};
	visit(start);
	return met;
}

Deno.test("an operator's node lists its source, and the source lists it, until it closes", () => {
	// Given: a channel read through a map
	const { receiver } = channel<number>({ panics: definePanicRuntime() });
	const doubled = map(receiver, (n) => n * 2);
	const source = graphNode(receiver);

	// When: both nodes are read
	const sources = graphNode(doubled).sources();
	const listeners = source.listeners();

	// Then: each names the other
	assertEquals(sources, [source], "the map should read the channel");

	assertEquals(
		listeners.map(isOperator),
		[true],
		"the channel should have one operator listening",
	);

	assertStrictEquals(
		unwrapOperator(listeners[0] ?? fail("there should be one")).node,
		graphNode(doubled),
		"the operator listening should feed the map's node",
	);

	// When: the map closes
	close(doubled);

	// Then: the link is gone from both ends
	assertEquals(source.listeners(), [], "the channel should have no listeners");

	assertEquals(
		graphNode(doubled).sources(),
		[],
		"the closed map should read nothing",
	);
});

Deno.test("every view of a node hands out the same handle", () => {
	// Given: a channel, a map of it, and the map's sink as its operator saw it
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	let sink: OperatorSink<number, unknown> | undefined;
	const passed = operator({
		source: receiver,
		start: (given: OperatorSink<number, unknown>) => {
			sink = given;
			return { observer: () => {} };
		},
	});

	// When: each view's handle is read
	const fromReceiver = graphNode(receiver);

	// Then: the channel's views share one handle, and so do the operator's
	assertStrictEquals(
		graphNode(sender),
		fromReceiver,
		"a channel's sender should hand out its receiver's node",
	);

	assertStrictEquals(
		main.Receiver.fromMini(receiver).meta.node(),
		fromReceiver,
		"a main view of the same node should hand out the same handle",
	);

	assertStrictEquals(
		graphNode(sink ?? fail("start should have run")),
		graphNode(passed),
		"an operator's sink should hand out its output's node",
	);
});

Deno.test("a node's listeners are as many as its audience's observers", () => {
	// Given: a channel, its handle and its audience
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const node = graphNode(receiver);
	const { observers } = audience(receiver);
	const counts: [number, number][] = [];
	const record = (): void => {
		counts.push([node.listeners().length, observers()]);
	};

	// When: a subscription, a map and a closing map come and go, then the stream ends
	record();
	subscribe(receiver, () => {});
	record();
	const doubled = map(receiver, (n) => n * 2);
	record();
	close(map(receiver, (n) => n + 1));
	record();
	sender.done();
	record();

	// Then: the two counts agree at every step
	assertEquals(
		counts,
		[
			[0, 0],
			[1, 1],
			[2, 2],
			[2, 2],
			[0, 0],
		],
		"the listeners should match the observers at every step",
	);

	assertEquals(
		node.ended() && graphNode(doubled).ended(),
		true,
		"the end should reach the map's node too",
	);
});

Deno.test("a subscription is a Subscriber, an operator an Operator", () => {
	// Given: a channel with a subscription, then a map
	const { receiver } = channel<number>({ panics: definePanicRuntime() });
	subscribe(receiver, () => {});
	map(receiver, (n) => n * 2);

	// When: its listeners are read
	const listeners = graphNode(receiver).listeners();

	// Then: they come in the order they attached, each as what it is
	assertEquals(
		listeners.map(isSubscriber),
		[true, false],
		"the subscription should come first, as a Subscriber",
	);
});

Deno.test("a handle is a representation: reflection reaches only functions, booleans and handles", () => {
	// Given: a channel read through two maps, one with a subscriber
	const { receiver } = channel<number>({ panics: definePanicRuntime() });
	const doubled = map(receiver, (n) => n * 2);
	subscribe(
		map(doubled, (n) => n + 1),
		() => {},
	);

	// When: everything reachable from the last map's upstream is walked
	const upstream =
		graphNode(doubled).sources()[0] ?? fail("there should be one");
	const met = reachable(upstream);

	// Then: it met only handles, their function members, booleans, and `node` payloads
	assertEquals(
		[...met].sort(),
		["boolean", "function", "handle", "payload:node"],
		"nothing but handles and plain data should be reachable",
	);

	assertEquals(
		Object.getOwnPropertyNames(upstream).sort(),
		HANDLE_MEMBERS,
		"a handle should have only its three members",
	);

	assert(Object.isFrozen(upstream), "a handle should be frozen");
});

Deno.test("a handle from sources() gives no way to subscribe to, send to or close its node", () => {
	// Given: a private upstream channel, seen only through a map's sources
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const doubled = map(receiver, (n) => n * 2);
	const upstream =
		graphNode(doubled).sources()[0] ?? fail("there should be one");

	// When: every member of the handle is called, and it is written to
	for (const name of HANDLE_MEMBERS) {
		const member: unknown = Reflect.get(upstream, name);
		if (typeof member === "function") member();
	}
	const written = Reflect.set(upstream, "send", () => {});

	// Then: nothing subscribed, nothing was sent, nothing closed, nothing was added
	assertEquals(
		audience(receiver).observers(),
		1,
		"only the map should observe the channel",
	);

	assertEquals(written, false, "a frozen handle should refuse a new member");

	assertEquals(
		upstream.ended(),
		false,
		"the channel should still be open after its handle was walked",
	);

	assert(
		isOk(sender.send(1)),
		"the channel's own sender should still be the one way to send",
	);
});

Deno.test("a merge's node reads every arm", () => {
	// Given: three channels merged, one arm a secondary
	const panics = definePanicRuntime();
	const [a, b, c] = [
		channel<number>({ panics }),
		channel<number>({ panics }),
		channel<number>({ panics }),
	];
	const merged = merge(a.receiver, [
		b.receiver,
		{ input: c.receiver, mode: "secondary" },
	]);

	// When: the merge's sources are read
	const sources = graphNode(merged).sources();

	// Then: it reads all three arms, in the order it followed them
	assertEquals(
		sources,
		[graphNode(a.receiver), graphNode(b.receiver), graphNode(c.receiver)],
		"the merge should read every arm",
	);

	assertEquals(
		graphNode(c.receiver).listeners().map(isOperator),
		[true],
		"the secondary arm should list the merge as an operator, not a subscriber",
	);

	// When: the merge closes
	close(merged);

	// Then: no arm has a listener left
	assertEquals(
		[a, b, c].map(({ receiver }) => graphNode(receiver).listeners().length),
		[0, 0, 0],
		"closing the merge should unlink every arm",
	);
});

Deno.test("switchLatest's sources move to the newest inner", () => {
	// Given: a stream of receivers, switched, with two inners
	const panics = definePanicRuntime();
	const outer = channel<Receiver<number>>({ panics });
	const first = channel<number>({ panics });
	const second = channel<number>({ panics });
	const latest = switchLatest(outer.receiver);
	subscribe(latest, () => {});

	// When: the first inner arrives, then the second
	outer.sender.send(first.receiver);
	const whileFirst = graphNode(latest).sources();
	outer.sender.send(second.receiver);
	const whileSecond = graphNode(latest).sources();

	// Then: it reads the outer and the newest inner, and the first is let go
	assertEquals(
		whileFirst,
		[graphNode(outer.receiver), graphNode(first.receiver)],
		"it should read the outer and the first inner",
	);

	assertEquals(
		whileSecond,
		[graphNode(outer.receiver), graphNode(second.receiver)],
		"it should read the outer and the second inner only",
	);

	assertEquals(
		graphNode(first.receiver).listeners(),
		[],
		"the dropped inner should have no listener left",
	);
});

Deno.test("mergeAll's node reads every live inner", () => {
	// Given: a stream of receivers, merged, with two inners
	const panics = definePanicRuntime();
	const outer = channel<Receiver<number>>({ panics });
	const first = channel<number>({ panics });
	const second = channel<number>({ panics });
	const all = mergeAll(outer.receiver);
	subscribe(all, () => {});
	outer.sender.send(first.receiver);
	outer.sender.send(second.receiver);

	// When: the first inner ends
	first.sender.done();

	// Then: it reads the outer and the inner still live
	assertEquals(
		graphNode(all).sources(),
		[graphNode(outer.receiver), graphNode(second.receiver)],
		"it should read the outer and the live inner",
	);
});
