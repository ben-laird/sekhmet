/**
 * A view's node in nun's event graph: `graphNode(view)`, one read-only
 * handle per node, whose `sources()` and `listeners()` follow the links an
 * operator makes and breaks (and the arms and inners `merge`,
 * `switchLatest` and `mergeAll` follow), and which is a representation of its node,
 * never a way in.
 */

import { isOk, type Result } from "@sekhmet/enum/result/mini";
import { definePanicRuntime } from "@sekhmet/panic/mini";
import { getStructParams } from "@sekhmet/primordials/struct";
import {
	assert,
	assertEquals,
	assertStrictEquals,
	assertThrows,
	fail,
} from "@std/assert";
import type { GraphNode } from "@/src/graph/mini/graph.ts";
import { CENSUS } from "@/src/kernel/nun.ts";
import { isOperator, isSubscriber } from "@/src/listener/mini/predicates.ts";
import { unwrapOperator } from "@/src/listener/mini/unwrap.ts";
import * as main from "@/src/receiver/main/mod.ts";
import { VirtualScheduler } from "@/src/scheduler/scheduler.ts";
import { fanOut } from "@/src/sender/mini/fan-out.ts";
import * as senderTransforms from "@/src/sender/mini/transform.ts";
import { audience, closeWhenUnobserved } from "./audience.ts";
import { batch } from "./batch.ts";
import { channel } from "./channel.ts";
import { close, Receiver, subscribe } from "./core.ts";
import { debounce } from "./debounce.ts";
import { distinct } from "./distinct.ts";
import { failFast } from "./fail-fast.ts";
import { mergeAll, switchLatest } from "./flatten.ts";
import { graphNode } from "./graph-node.ts";
import { merge } from "./merge.ts";
import { type OperatorSink, operator } from "./operator.ts";
import { scan } from "./scan.ts";
import { filter, map } from "./transform.ts";

/** The members a handle has, and nothing more. */
const HANDLE_MEMBERS = ["ended", "label", "listeners", "sources"];

/** The label the tests give a channel. */
const NUMBERS = "numbers";

/** The label the tests give an operator of their own. */
const TWICE = "twice";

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

/** The name of the panic a forged key to a node's place raises. */
const FORGED_KEY_PANIC = "Panic (nun/ForgedGraphKey)";

/**
 * Pokes everything reachable from `start` by its own and symbol keys:
 * visits each member, and calls each function with no argument and with
 * `forge`, as a builder of a counterfeit handle would be passed. A
 * presence stream it meets is a view of its own, so it stops there.
 * Returns the names of what the calls threw.
 */
function poke({
	start,
	forge,
}: {
	readonly start: object;
	readonly forge: () => GraphNode;
}): Set<string> {
	const thrown = new Set<string>();
	const seen = new Set<unknown>();
	const visit = (value: unknown): void => {
		if (typeof value !== "object" && typeof value !== "function") return;
		if (value === null || seen.has(value) || value instanceof Receiver) return;
		seen.add(value);
		for (const key of Reflect.ownKeys(value)) {
			const member: unknown = Reflect.get(value, key);
			visit(member);
			if (typeof member !== "function") continue;
			for (const args of [[], [forge]]) {
				try {
					visit(Reflect.apply(member, value, args));
				} catch (error) {
					thrown.add(error instanceof Error ? error.name : typeof error);
				}
			}
		}
	};
	visit(start);
	return thrown;
}

/** Whether a listener is main's, whose methods mini's lacks. */
function hasMethods(listener: object): boolean {
	return typeof Reflect.get(listener, "isOperator") === "function";
}

/** A counterfeit handle, which nothing reachable should ever cache. */
function counterfeit(): GraphNode {
	return Object.freeze({
		label: "forged",
		sources: () => [],
		listeners: () => [],
		ended: () => true,
	});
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
	const { receiver } = channel<number>({ panics: definePanicRuntime() });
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
		graphNode(main.Receiver.fromMini(receiver)),
		fromReceiver,
		"graphNode on a main view of the same node should hand out the same mini handle",
	);

	assertStrictEquals(
		graphNode(sink ?? fail("start should have run")),
		graphNode(passed),
		"an operator's sink should hand out its output's node",
	);
});

Deno.test("each form has its own handle, listing listeners and sources of its form", () => {
	// Given: a channel read through a map, and two main views of the channel
	const { receiver } = channel<number>({ panics: definePanicRuntime() });
	const doubled = map(receiver, (n) => n * 2);
	const first = main.Receiver.fromMini(receiver);
	const second = main.Receiver.fromMini(receiver);

	// When: the mini handle and the main views' handles are read
	const mini = graphNode(receiver);
	const fromMain = first.meta.node();

	// Then: the main views share one main handle, another object than the mini one
	assertStrictEquals(
		second.meta.node(),
		fromMain,
		"two main views of a node should hand out the same main handle",
	);

	assert(
		fromMain !== mini,
		"a node's main handle should be another object than its mini handle",
	);

	// Then: the mini handle lists mini Listeners carrying mini handles
	const [listener] = mini.listeners();

	assert(
		listener !== undefined && !hasMethods(listener),
		"a mini handle should list mini Listeners",
	);

	assertStrictEquals(
		unwrapOperator(listener).node,
		graphNode(doubled),
		"a mini Listener should carry the mini handle of the node it feeds",
	);

	assertStrictEquals(
		graphNode(doubled).sources()[0],
		mini,
		"a mini handle's sources should be mini handles",
	);

	// Then: the main handle lists main Listeners carrying main handles
	const [mainListener] = fromMain.listeners();

	assert(
		mainListener !== undefined && hasMethods(mainListener),
		"a main handle should list main Listeners",
	);

	assertStrictEquals(
		mainListener.unwrapOperator().node,
		main.Receiver.fromMini(doubled).meta.node(),
		"a main Listener should carry the main handle of the node it feeds",
	);

	assertStrictEquals(
		main.Receiver.fromMini(doubled).meta.node().sources()[0],
		fromMain,
		"a main handle's sources should be main handles",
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

Deno.test("every view that offers a node lists as many listeners as its audience counts", () => {
	// Given: a graph of channels, built-ins and an operator of one's own, keeping its sink
	const panics = definePanicRuntime();
	const a = channel<number>({ panics });
	const b = channel<number>({ panics });
	const outer = channel<Receiver<number>>({ panics });
	let sink: OperatorSink<number, unknown> | undefined;
	const own = operator({
		source: a.receiver,
		start: (given: OperatorSink<number, unknown>) => {
			sink = given;
			return { observer: () => {} };
		},
	});
	const merged = merge(
		map(a.receiver, (n) => n * 2),
		[{ input: b.receiver, mode: "secondary" }],
	);
	const latest = switchLatest(outer.receiver);
	const all = mergeAll(outer.receiver);
	const shared = closeWhenUnobserved(merged);
	const receivers = [
		a.receiver,
		b.receiver,
		outer.receiver,
		own,
		merged,
		latest,
		all,
		shared,
	];
	const mismatches: string[] = [];
	const check = (step: string): void => {
		const views = [...receivers, sink ?? fail("start should have run")];
		views.forEach((view, at) => {
			const listening = graphNode(view).listeners().length;
			const counted = audience(view).observers();
			if (listening !== counted) {
				mismatches.push(
					`${step}: view ${at} lists ${listening}, counts ${counted}`,
				);
			}
		});
	};

	// When: subscribers come and go, inners switch, arms end, and views close
	check("built");
	const watching = subscribe(shared, () => {});
	subscribe(latest, () => {});
	subscribe(all, () => {});
	subscribe(own, () => {});
	check("subscribed");
	outer.sender.send(a.receiver);
	outer.sender.send(b.receiver);
	check("inners sent");
	a.sender.done();
	check("primary arm done");
	watching.close();
	check("shared unobserved");
	close(all);
	outer.sender.done();
	b.sender.done();
	check("ended");

	// Then: at every step, each node lists exactly what its audience counts
	assertEquals(
		mismatches,
		[],
		"listeners().length should equal observers() wherever a node is offered",
	);
});

Deno.test("no sender offers a node: a channel's is reached through its receiver", () => {
	// Given: a channel's sender and senders derived from it
	const panics = definePanicRuntime();
	const { sender, receiver } = channel<number>({ panics });
	const other = channel<number>({ panics });
	const senders = [
		sender,
		senderTransforms.preprocess(sender, (word: string) => word.length),
		senderTransforms.filter(sender, (n) => n > 0),
		fanOut(sender, [other.sender]),
	];

	// When: graphNode is asked for a sender's node, which the types refuse
	const asked = (): GraphNode => {
		// @ts-expect-error: a sender is no node in the event graph
		return graphNode(sender);
	};

	// Then: no sender, nor its audience, carries a way to a node
	assertEquals(
		senders
			.flatMap((each) => {
				return [...Reflect.ownKeys(each), ...Reflect.ownKeys(audience(each))];
			})
			.filter((key) => String(key).includes("place")),
		[],
		"no sender nor sender's audience should hold a way to a node's place",
	);

	assertEquals(
		typeof asked,
		"function",
		"asking for a sender's node should not compile, so it is never called",
	);

	assertEquals(
		graphNode(receiver).listeners().length,
		audience(receiver).observers(),
		"the channel's node, reached through its receiver, should list what it counts",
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
	// Given: a named channel read through two maps, one with a subscriber
	const { receiver } = channel<number>({
		panics: definePanicRuntime(),
		label: NUMBERS,
	});
	const doubled = map(receiver, (n) => n * 2);
	subscribe(
		map(doubled, (n) => n + 1),
		() => {},
	);

	// When: everything reachable from the last map's upstream is walked
	const upstream =
		graphNode(doubled).sources()[0] ?? fail("there should be one");
	const met = reachable(upstream);
	const mainUpstream =
		main.Receiver.fromMini(doubled).meta.node().sources()[0] ??
		fail("there should be one");
	const metFromMain = reachable(mainUpstream);

	// Then: it met only handles, their members and labels, booleans, and `node` payloads
	assertEquals(
		[...met].sort(),
		["boolean", "function", "handle", "payload:node", "string"],
		"nothing but handles and plain data should be reachable",
	);

	assertEquals(
		[...metFromMain].sort(),
		["boolean", "function", "handle", "payload:node", "string"],
		"nothing but main handles and plain data should be reachable from a main handle",
	);

	assert(Object.isFrozen(mainUpstream), "a main handle should be frozen");

	assertEquals(
		Object.getOwnPropertyNames(upstream).sort(),
		HANDLE_MEMBERS,
		"a handle should have only its four members",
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

Deno.test("nothing reachable from an audience, a sink or a census can replace a node's handle", () => {
	// Given: a named channel, an operator of its own keeping its sink, and a builder of a counterfeit
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
		label: NUMBERS,
	});
	let sink: OperatorSink<number, unknown> | undefined;
	const passed = operator({
		source: receiver,
		label: TWICE,
		start: (given: OperatorSink<number, unknown>) => {
			sink = given;
			return { observer: () => {} };
		},
	});
	const node = graphNode(receiver);
	const output = graphNode(passed);
	let forged = 0;
	const forge = (): GraphNode => {
		forged += 1;
		return counterfeit();
	};

	// When: everything reachable from the audiences and a main view's meta is poked
	const fromAudiences = poke({ start: audience(receiver), forge });
	const fromSender = poke({ start: audience(sender), forge });
	const fromMeta = poke({
		start: main.Receiver.fromMini(receiver).meta,
		forge,
	});

	// Then: an audience holds no way to a place, and a main meta's opens with nun's key alone
	assertEquals(
		[...fromAudiences, ...fromSender],
		[],
		"an audience should hold nothing that refuses or builds",
	);

	assertEquals(
		[...fromMeta],
		[],
		"a main meta's members should take no key and build nothing",
	);

	// When: everything reachable from the operator's sink is poked
	const fromSink = poke({
		start: sink ?? fail("start should have run"),
		forge,
	});

	// Then: the sink's way to its output's place refused every key but nun's, and no builder ran
	assertEquals(
		[...fromSink].filter((name) => name === FORGED_KEY_PANIC),
		[FORGED_KEY_PANIC],
		"the sink's way to the place should refuse a forged key",
	);

	assertEquals(forged, 0, "no reachable member should call a builder");

	assertStrictEquals(
		graphNode(receiver),
		node,
		"the node should still hand out its own handle",
	);

	assertStrictEquals(
		graphNode(passed),
		output,
		"the operator's output should still hand out its own handle",
	);

	assertEquals(
		[node.label, output.label],
		[NUMBERS, TWICE],
		"the handles should keep their own labels",
	);

	// When: the census in the receiver's params is asked for its place
	const { place } = getStructParams(receiver)[CENSUS];

	// Then: it refuses a key that isn't nun's
	assertThrows(
		() => Reflect.apply(place, undefined, [forge]),
		Error,
		"place in the event graph",
		"a census should open its place for nun's key alone",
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

Deno.test("built-in operators label their own nodes", () => {
	// Given: a channel, and one of each built-in operator over it
	const panics = definePanicRuntime();
	const { receiver } = channel<number>({ panics });
	const results = channel<Result<number, string>>({ panics });
	const streams = channel<Receiver<number>>({ panics });
	const scheduler = new VirtualScheduler();
	const built = [
		map(receiver, (n) => n),
		filter(receiver, () => true),
		distinct(receiver),
		scan(receiver, { initial: 0, step: (sum, n) => sum + n }),
		debounce(receiver, { delay: 1, scheduler }),
		batch(receiver, { size: 2 }),
		merge(receiver, []),
		closeWhenUnobserved(receiver),
		failFast(results.receiver),
		switchLatest(streams.receiver),
		mergeAll(streams.receiver),
	];

	// When: their nodes' labels are read
	const labels = built.map((view) => graphNode(view).label);

	// Then: each is named for its operator
	assertEquals(
		labels,
		[
			"map",
			"filter",
			"distinct",
			"scan",
			"debounce",
			"batch",
			"merge",
			"closeWhenUnobserved",
			"failFast",
			"switchLatest",
			"mergeAll",
		],
		"each built-in should label its node with its own name",
	);
});

Deno.test("channel and operator take an optional label", () => {
	// Given: a named channel, an unnamed one, and a named operator of one's own
	const panics = definePanicRuntime();
	const named = channel<number>({ panics, label: NUMBERS });
	const unnamed = channel<number>({ panics });
	const twice = operator({
		source: named.receiver,
		label: TWICE,
		start: (sink: OperatorSink<number, unknown>) => {
			return { observer: () => sink.send(0) };
		},
	});

	// When: their labels are read
	const labels = [named.receiver, unnamed.receiver, twice].map((view) => {
		return graphNode(view).label;
	});

	// Then: each holds the name it was given, or none
	assertEquals(
		labels,
		[NUMBERS, undefined, TWICE],
		"a node should carry the label it was given, or none",
	);
});
