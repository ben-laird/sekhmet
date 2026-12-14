/**
 * A view leads nowhere near its node's intrinsics: no route from a
 * receiver, a sender or an operator's sink (own and symbol keys,
 * `getStructParams`, spread params, a Proxy, the observers and sinks nun
 * calls) hands out the node's write side or its place in the event graph,
 * and a forged view is refused, with `nun/ForeignView`, before nun calls
 * anything on it (#357). What nun hands a caller's own panic runtime is
 * pinned in `hostile-runtime.test.ts`.
 *
 * The first two tests pin findings F1 and F2 of #357's design: before the
 * seal, reflection on a receiver's params reached its node's `deliver`
 * through a fake `into`, and a substituted census or sink captured the key
 * that opened a node's place.
 *
 * Exercises `@sekhmet/nun`'s receivers, senders and operator sinks in both
 * forms: `channel`, `subscribe`, `operator`, the receiver and sender
 * combinators, `audience`, `graphNode`, `Receiver.fromMini` and `meta`.
 */

import { channel } from "@sekhmet/nun/channel";
import * as main from "@sekhmet/nun/receiver";
import * as mini from "@sekhmet/nun/receiver/mini";
import { VirtualScheduler } from "@sekhmet/nun/scheduler";
import { Sender } from "@sekhmet/nun/sender";
import * as miniSender from "@sekhmet/nun/sender/mini";
import * as signals from "@sekhmet/nun/signal/mini";
import { definePanicRuntime, type PanicRuntime } from "@sekhmet/panic";
import { sealed } from "@sekhmet/primordials/seal";
import { getStructParams, struct } from "@sekhmet/primordials/struct";
import { assert, assertEquals } from "@std/assert";

/** The value a stolen write side would send, which nobody should hear. */
const STOLEN = 666;

/** The word a derived sender's callback throws on. */
const BOOM = "boom";

/** A word a derived sender's callback takes. */
const OK_WORD = "fine";

/** The name of the panic nun raises for a view it didn't build. */
const FOREIGN_VIEW = "Panic (nun/ForeignView)";

/**
 * Runs `poke`, and returns the name of what it threw, or `undefined`: a
 * forged view is expected to panic, and its probes never to run.
 */
function attempt(poke: () => unknown): string | undefined {
	try {
		poke();
		return undefined;
	} catch (error) {
		return error instanceof Error ? error.name : typeof error;
	}
}

/** Whether a value is an object or a function, so it can hold keys. */
function isKeyed(value: unknown): value is object {
	return (
		(typeof value === "object" && value !== null) || typeof value === "function"
	);
}

/** A panic runtime whose hook keeps each panic's payload instead of logging it. */
function quietRuntime(): {
	readonly panics: PanicRuntime;
	readonly reported: unknown[];
} {
	const panics = definePanicRuntime();
	const reported: unknown[] = [];
	panics.setHook(({ payload }) => void reported.push(payload));
	return { panics, reported };
}

/** A function that records every argument it is called with, as a probe. */
function recorder(): {
	readonly probe: (...args: unknown[]) => undefined;
	readonly calls: unknown[][];
} {
	const calls: unknown[][] = [];
	return {
		probe: (...args) => {
			calls.push(args);
			return undefined;
		},
		calls,
	};
}

/**
 * Three forgeries of a real view, each with the view's prototype, so
 * `instanceof` passes: one whose box and struct params are a probe, a
 * spread of the view (its real box, on another object), and a Proxy of the
 * view that passes the box and params through and answers every other key
 * with the probe.
 */
function forgeries({
	view,
	probe,
}: {
	readonly view: object;
	readonly probe: (...args: unknown[]) => undefined;
}): readonly { readonly name: string; readonly forged: object }[] {
	const prototype = Reflect.getPrototypeOf(view);
	const keyed = Object.setPrototypeOf(
		{ [sealed]: probe, [struct]: { [sealed]: probe } },
		prototype,
	);
	const spread = Object.setPrototypeOf({ ...view }, prototype);
	const proxy = new Proxy(view, {
		get: (target, key) => {
			if (key === sealed || key === struct) return Reflect.get(target, key);
			return probe;
		},
	});
	return [
		{ name: "keyed", forged: keyed },
		{ name: "spread", forged: spread },
		{ name: "proxy", forged: proxy },
	];
}

/** A public entry point that takes a view, called with a stand-in for it. */
interface EntryPoint {
	readonly name: string;
	readonly call: (view: unknown) => unknown;
}

/** Calls `fn` with `args`, past the types: a forged view is no view. */
function forge(fn: unknown, ...args: unknown[]): unknown {
	return typeof fn === "function" ? Reflect.apply(fn, undefined, args) : fn;
}

/** Every public function that takes a receiver, in either form. */
const RECEIVER_ENTRY_POINTS: readonly EntryPoint[] = [
	{ name: "subscribe", call: (v) => forge(mini.subscribe, v, () => {}) },
	{ name: "close", call: (v) => forge(mini.close, v) },
	{ name: "lifetime", call: (v) => forge(mini.lifetime, v) },
	{ name: "values", call: (v) => forge(mini.values, v) },
	{ name: "graphNode", call: (v) => forge(mini.graphNode, v) },
	{ name: "audience", call: (v) => forge(mini.audience, v) },
	{
		name: "closeWhenUnobserved",
		call: (v) => forge(mini.closeWhenUnobserved, v),
	},
	{ name: "map", call: (v) => forge(mini.map, v, (n: number) => n) },
	{ name: "filter", call: (v) => forge(mini.filter, v, () => true) },
	{
		name: "scan",
		call: (v) => forge(mini.scan, v, { initial: 0, step: () => 0 }),
	},
	{ name: "distinct", call: (v) => forge(mini.distinct, v) },
	{ name: "batch", call: (v) => forge(mini.batch, v, { size: 2 }) },
	{
		name: "debounce",
		call: (v) => {
			return forge(mini.debounce, v, {
				delay: 1,
				scheduler: new VirtualScheduler(),
			});
		},
	},
	{ name: "failFast", call: (v) => forge(mini.failFast, v) },
	{ name: "firstWhere", call: (v) => forge(mini.firstWhere, v, () => true) },
	{ name: "merge", call: (v) => forge(mini.merge, v, []) },
	{ name: "switchLatest", call: (v) => forge(mini.switchLatest, v) },
	{ name: "mergeAll", call: (v) => forge(mini.mergeAll, v) },
	{
		name: "operator",
		call: (v) => {
			return forge(mini.operator, {
				source: v,
				start: () => ({ observer: () => {} }),
			});
		},
	},
	{
		// A main receiver comes back as it is, unread, so the view is used after
		name: "Receiver.fromMini, then subscribe",
		call: (v) => {
			return forge(mini.subscribe, forge(main.Receiver.fromMini, v), () => {});
		},
	},
	{
		name: "main subscribe",
		call: (v) =>
			Reflect.apply(main.Receiver.prototype.subscribe, v, [() => {}]),
	},
];

/** Every public function that takes a sender, in either form. */
function senderEntryPoints(real: Sender<number>): readonly EntryPoint[] {
	return [
		{ name: "audience", call: (v) => forge(mini.audience, v) },
		{
			name: "preprocess",
			call: (v) => forge(miniSender.preprocess, v, (n: number) => n),
		},
		{ name: "filter", call: (v) => forge(miniSender.filter, v, () => true) },
		{ name: "fanOut", call: (v) => forge(miniSender.fanOut, v, []) },
		{ name: "fanOut target", call: (v) => forge(miniSender.fanOut, real, [v]) },
		{
			name: "main preprocess",
			call: (v) => Reflect.apply(Sender.prototype.preprocess, v, [() => 0]),
		},
		{
			name: "main fanOut target",
			call: (v) => Reflect.apply(Sender.prototype.fanOut, real, [[v]]),
		},
	];
}

/** Every public function that takes an operator's sink. */
const SINK_ENTRY_POINTS: readonly EntryPoint[] = [
	{ name: "audience", call: (v) => forge(mini.audience, v) },
	{ name: "graphNode", call: (v) => forge(mini.graphNode, v) },
];

/** An operator's sink, kept from its `start`, over a channel of its own. */
function keptSink(panics: PanicRuntime): mini.OperatorSink<number, unknown> {
	const { receiver } = mini.channel<number>({ panics });
	let sink: mini.OperatorSink<number, unknown> | undefined;
	mini.operator({
		source: receiver,
		start: (given: mini.OperatorSink<number, unknown>) => {
			sink = given;
			return { observer: () => {} };
		},
	});

	assert(sink !== undefined, "an operator's start should run as it is built");
	return sink;
}

/**
 * Hands every forgery of `view` to every entry point, and returns what
 * each threw that wasn't a foreign-view panic, named `entry/forgery`.
 */
function refusals({
	view,
	entryPoints,
	probe,
}: {
	readonly view: object;
	readonly entryPoints: readonly EntryPoint[];
	readonly probe: (...args: unknown[]) => undefined;
}): string[] {
	const wrong: string[] = [];
	for (const { name, forged } of forgeries({ view, probe })) {
		for (const entry of entryPoints) {
			const thrown = attempt(() => entry.call(forged));
			if (thrown !== FOREIGN_VIEW) {
				wrong.push(`${entry.name}/${name}: ${thrown ?? "returned"}`);
			}
		}
	}
	return wrong;
}

Deno.test("no function reachable from a receiver's params hands out its node (F1)", () => {
	// Given: a channel with a subscriber, and a fake node to feed that records what it is handed
	const { receiver } = mini.channel<number>({
		panics: quietRuntime().panics,
	});
	const heard: number[] = [];
	mini.subscribe(receiver, (signal) => {
		if (signals.isNext(signal)) heard.push(signals.unwrap(signal));
	});
	const handed: unknown[] = [];
	const into = {
		addSource: (source: unknown) => void handed.push(source),
		removeSource: () => {},
		place: () => undefined,
		subject: () => undefined,
	};

	// When: every function under the params' keys is called as a way to observe, linked to the fake, and what it hands over is told to deliver
	const params: unknown = getStructParams(receiver);
	const members = isKeyed(params)
		? Reflect.ownKeys(params).map((key) => Reflect.get(params, key))
		: [];
	for (const member of members) {
		if (typeof member !== "function") continue;
		attempt(() =>
			Reflect.apply(member, params, [{ observer: () => {}, into }]),
		);
	}
	for (const node of handed) {
		const deliver = isKeyed(node) ? Reflect.get(node, "deliver") : undefined;
		if (typeof deliver !== "function") continue;
		attempt(() => Reflect.apply(deliver, node, [signals.Next(STOLEN)]));
	}

	// Then: nothing was handed over, and the subscriber heard nothing
	assertEquals(handed, [], "no route from a receiver should hand out its node");

	assertEquals(
		heard,
		[],
		"nothing reached from a receiver should send on its channel",
	);
});

Deno.test("a substituted census or sink never captures what opens a node's place (F2)", () => {
	// Given: a receiver, an operator's sink kept from its start, and probes that record what they are handed
	const { panics } = quietRuntime();
	const { receiver } = mini.channel<number>({ panics });
	const sink = keptSink(panics);
	const { probe, calls } = recorder();
	const probes = { place: probe, observers: probe, watch: probe };
	const params: object = getStructParams(receiver);
	const paramKeys = Reflect.ownKeys(params).filter((key) => {
		return typeof key === "symbol";
	});

	// When: each of the sink's keys holds a probe in a forged sink, and each of the params' symbol keys a probe in spread params, mini's and main's
	const thrown: (string | undefined)[] = [];
	for (const key of Reflect.ownKeys(sink)) {
		const forged = { ...sink, [key]: probe };
		thrown.push(attempt(() => forge(mini.graphNode, forged)));
	}
	for (const key of paramKeys) {
		for (const forged of [probe, probes]) {
			const spread = { ...params, [key]: forged };
			thrown.push(
				attempt(() => {
					const view: unknown = Reflect.construct(mini.Receiver, [spread]);
					return forge(mini.graphNode, view);
				}),
			);
			thrown.push(
				attempt(() => {
					const view: unknown = Reflect.construct(main.Receiver, [spread]);
					const meta = isKeyed(view) ? Reflect.get(view, "meta") : undefined;
					return isKeyed(meta) ? Reflect.get(meta, "node")() : undefined;
				}),
			);
		}
	}

	// Then: no probe was handed anything, and nun refused every forgery as foreign
	assertEquals(calls, [], "no probe should capture a key to a place");

	assertEquals(
		thrown.filter((name) => name !== FOREIGN_VIEW),
		[],
		"every forged view should panic as foreign",
	);
});

Deno.test("every public function refuses a forged, spread or proxied receiver, calling nothing on it", () => {
	// Given: a real receiver of each form, and a probe its forgeries hold
	const { panics } = quietRuntime();
	const { probe, calls } = recorder();
	const views = [
		mini.channel<number>({ panics }).receiver,
		channel<number>({ panics }).receiver,
	];

	// When: each forgery of each is handed to every entry point that takes a receiver
	const wrong = views.flatMap((view) => {
		return refusals({ view, entryPoints: RECEIVER_ENTRY_POINTS, probe });
	});

	// Then: each panicked as foreign, and no probe ran
	assertEquals(wrong, [], "every entry point should refuse a forged receiver");

	assertEquals(calls, [], "no probe on a forged receiver should be called");
});

Deno.test("a receiver can't be built from params nun didn't make, its own spread included", () => {
	// Given: a real receiver, and params spread from it or forged
	const { receiver } = mini.channel<number>({
		panics: quietRuntime().panics,
	});
	const { probe, calls } = recorder();
	const params = [
		{ ...getStructParams(receiver) },
		getStructParams(receiver),
		{ [sealed]: probe },
		{},
	];

	// When: a receiver of each form is built from each
	const thrown = params.flatMap((given) => {
		return [mini.Receiver, main.Receiver].map((form) => {
			return attempt(() => Reflect.construct(form, [given]));
		});
	});

	// Then: every one panicked as foreign, and no probe ran
	assertEquals(
		thrown.filter((name) => name !== FOREIGN_VIEW),
		[],
		"a receiver should be built only from params nun made",
	);

	assertEquals(calls, [], "no probe in forged params should be called");
});

Deno.test("every public function refuses a forged, spread or proxied sender, calling nothing on it", () => {
	// Given: a real sender of each form, a target for fan-outs, and a probe
	const { panics } = quietRuntime();
	const { probe, calls } = recorder();
	const real = channel<number>({ panics }).sender;
	const views = [mini.channel<number>({ panics }).sender, real];

	// When: each forgery of each is handed to every entry point that takes a sender
	const wrong = views.flatMap((view) => {
		return refusals({ view, entryPoints: senderEntryPoints(real), probe });
	});

	// Then: each panicked as foreign, and no probe ran
	assertEquals(wrong, [], "every entry point should refuse a forged sender");

	assertEquals(calls, [], "no probe on a forged sender should be called");
});

Deno.test("every public function refuses a forged, spread or proxied operator sink, calling nothing on it", () => {
	// Given: a real sink, and a probe
	const { probe, calls } = recorder();
	const sink = keptSink(quietRuntime().panics);

	// When: each forgery is handed to every entry point that takes a sink
	const wrong = refusals({ view: sink, entryPoints: SINK_ENTRY_POINTS, probe });

	// Then: each panicked as foreign, and no probe ran
	assertEquals(wrong, [], "every entry point should refuse a forged sink");

	assertEquals(calls, [], "no probe on a forged sink should be called");
});

Deno.test("a forged arm or inner fails the operator that follows it, as a foreign-view panic", () => {
	// Given: a merge with a forged arm, and a switch that is sent a forged inner
	const { panics, reported } = quietRuntime();
	const { probe, calls } = recorder();
	const real = mini.channel<number>({ panics }).receiver;
	const forged = forgeries({ view: real, probe })[0]?.forged;
	const ends: string[] = [];
	const hearEnd = (signal: signals.Signal<unknown, unknown>): void => {
		if (signals.isEnded(signal)) ends.push(String(signal));
	};

	// When: the merge is built and subscribed, and the forged inner is sent
	forge(mini.subscribe, forge(mini.merge, real, [forged]), hearEnd);
	const outer = mini.channel<unknown>({ panics });
	forge(mini.subscribe, forge(mini.switchLatest, outer.receiver), hearEnd);
	outer.sender.send(forged);

	// Then: both ended panicked, with the foreign-view panic, and no probe ran
	assertEquals(
		reported.map((payload) => {
			return payload instanceof Error ? payload.name : typeof payload;
		}),
		[FOREIGN_VIEW, FOREIGN_VIEW],
		"each operator should fail with the foreign-view panic",
	);

	assertEquals(ends.length, 2, "both outputs should have ended");

	assertEquals(calls, [], "no probe on a forged arm or inner should be called");
});

Deno.test("a holder can't plant a close that nun calls on a shared derived sender", () => {
	// Given: a derived sender whose callback throws on one word, shared by two holders, in each form
	const { panics } = quietRuntime();
	const { probe, calls } = recorder();
	const throwing = (word: string): number => {
		if (word === BOOM) throw new Error(BOOM);
		return word.length;
	};
	const mainDerived = channel<number>({ panics }).sender.preprocess(throwing);
	const miniDerived = miniSender.preprocess(
		mini.channel<number>({ panics }).sender,
		throwing,
	);

	// When: one holder plants a close on each, and the other's send throws in the callback
	const planted = [mainDerived, miniDerived].map((view) => {
		return Reflect.set(view, "close", probe);
	});
	const refused = [
		mainDerived.send(BOOM).isErr(),
		attempt(() => miniDerived.send(BOOM)),
	];

	// Then: nothing was planted, nun closed each view through its own lifetime, and later sends are refused
	assertEquals(planted, [false, false], "a derived sender should be frozen");

	assertEquals(calls, [], "nun should never call a close read off the view");

	assertEquals(
		refused,
		[true, undefined],
		"the throwing send should be refused, not panic",
	);

	assertEquals(
		mainDerived.send(OK_WORD).isErr(),
		true,
		"a closed view should refuse later sends",
	);
});

Deno.test("a setter planted on Object.prototype for the struct key never hears a receiver's seeds", () => {
	// Given: a setter on Object.prototype that keeps whatever Struct assigns under its key
	const { panics } = quietRuntime();
	const heard: unknown[] = [];
	Object.defineProperty(Object.prototype, struct, {
		configurable: true,
		set(this: object, params: unknown) {
			heard.push(params);
			Object.defineProperty(this, struct, {
				value: params,
				writable: true,
				enumerable: true,
				configurable: true,
			});
		},
	});
	let built: unknown[] = [];
	try {
		// When: receivers of every kind are built: channels, operator outputs, presence streams, main views
		const source = mini.channel<number>({ panics });
		const outer = mini.channel<mini.Receiver<number, unknown>>({ panics });
		built = [
			source.receiver,
			channel<number>({ panics }).receiver,
			mini.map(source.receiver, String),
			mini.operator({
				source: source.receiver,
				start: () => ({ observer: () => {} }),
			}),
			mini.audience(source.receiver).presence(),
			mini.merge(source.receiver, [outer.receiver]),
			mini.switchLatest(outer.receiver),
			main.Receiver.fromMini(source.receiver),
			channel<number>({ panics }).receiver.map(String).closeWhenUnobserved(),
		];
	} finally {
		Reflect.deleteProperty(Object.prototype, struct);
	}

	// Then: the setter heard every receiver built, and nothing it heard builds a receiver
	assert(
		heard.length >= built.length,
		"the setter should hear each receiver's construction",
	);

	assertEquals(
		heard.map((params) =>
			attempt(() => Reflect.construct(mini.Receiver, [params])),
		),
		heard.map(() => FOREIGN_VIEW),
		"nothing the setter heard should construct a receiver",
	);
});

Deno.test("a holder can't plant a method or a meta on a shared receiver or subscription", () => {
	/** The value the other holder sends and should hear. */
	const VALUE = 7;

	// Given: receivers and subscriptions of each form nun built, each shared by two holders
	const { panics } = quietRuntime();
	const { probe, calls } = recorder();
	const shared = channel<number>({ panics });
	const source = mini.channel<number>({ panics });
	const mainSubscription = shared.receiver.map(String).subscribe(() => {});
	const miniSubscription = mini.subscribe(source.receiver, () => {});
	const views: object[] = [
		shared.receiver,
		shared.receiver.map(String),
		shared.receiver.meta.audience().presence(),
		source.receiver,
		mini.map(source.receiver, String),
		main.Receiver.fromMini(source.receiver),
		mainSubscription,
		mainSubscription.ended,
		miniSubscription,
		miniSubscription.ended,
	];

	// When: one holder tries to plant a method and a meta on each, and the other subscribes
	const planted = views.map((view) => {
		return [
			Reflect.defineProperty(view, "subscribe", { value: probe }),
			Reflect.set(view, "meta", { node: probe, audience: probe }),
			Reflect.set(view, "close", probe),
		];
	});
	const heard: number[] = [];
	shared.receiver.subscribe((signal) => {
		if (signal.isNext()) heard.push(signal.unwrap());
	});
	shared.sender.send(VALUE);

	// Then: each is frozen, nothing was planted, and the other holder heard the value
	assertEquals(
		views.map((view) => Object.isFrozen(view)),
		views.map(() => true),
		"every receiver and subscription nun built should be frozen",
	);

	assertEquals(
		planted,
		views.map(() => [false, false, false]),
		"no holder should plant a method or a meta",
	);

	assertEquals(calls, [], "no planted function should run");

	assertEquals(heard, [VALUE], "the other holder should hear its value");
});
