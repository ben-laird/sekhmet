/**
 * The recorder: a traced channel and the operators over it report each
 * send and each delivery, a delivery names the send that queued it even
 * when it runs later, spans end innermost first, and the trace
 * is plain data with dense ids. Consumers hear it once the graph is quiet,
 * each isolated from the others.
 */

import { channel, type Sender } from "@sekhmet/nun";
import { VirtualScheduler } from "@sekhmet/nun/scheduler";
import { NunRecord, Sent } from "@sekhmet/nun/trace-record";
import { definePanicRuntime, Panic, panicWithoutCause } from "@sekhmet/panic";
import { getStructParams } from "@sekhmet/primordials/struct";
import { assertEquals, assertThrows } from "@std/assert";
import { End } from "@/src/record/main/mod.ts";
import { type TraceEvent, tracing } from "./recorder.ts";

/** The kind of each event's record, in order. */
function kinds(events: readonly TraceEvent[]): string[] {
	return events.map((event) => event.record.toJSON().kind);
}

/** The events that begin a span, in order: what a trace's timeline reads as. */
function begun(events: readonly TraceEvent[]): TraceEvent[] {
	return events.filter((event) => event.phase === "begin");
}

/** The node a `Sent` or `Delivery` record is about. */
function nodeOf(event: TraceEvent | undefined): number | undefined {
	const json = event?.record.toJSON();
	if (json?.kind === "Sent" || json?.kind === "Delivery") {
		return json.node;
	}
	return undefined;
}

Deno.test("a send through map traces Sent, Delivery, Sent, Delivery, each delivery caused by its send", () => {
	// Given: a traced channel, a map over it, and a subscriber at the end
	const panics = definePanicRuntime();
	const { tracer, trace } = tracing({ panics });
	const { sender, receiver } = channel<number>({ panics, tracer });
	receiver.map((n) => n * 2).subscribe(() => {});
	const act = trace.mark("act");

	// When: one value is sent
	sender.send(1);

	// Then: the source's send and delivery, then map's, each nested in the last
	const [sourceSent, sourceDelivery, mapSent, mapDelivery] = begun(
		trace.since(act),
	);

	assertEquals(
		kinds(begun(trace.since(act))),
		["Sent", "Delivery", "Sent", "Delivery"],
		"the send should trace the source's send and delivery, then map's",
	);

	assertEquals(
		[sourceDelivery?.causes, mapDelivery?.causes],
		[[sourceSent?.id], [mapSent?.id]],
		"each delivery should name the send that queued it",
	);

	assertEquals(
		[sourceDelivery?.parent, mapSent?.parent, mapDelivery?.parent],
		[sourceSent?.id, sourceDelivery?.id, mapSent?.id],
		"a send delivered at once should hold its delivery, and map should send inside the source's delivery",
	);

	assertEquals(
		[nodeOf(sourceSent), nodeOf(mapSent)],
		[nodeOf(sourceDelivery), nodeOf(mapDelivery)],
		"each delivery should be on the node its send was",
	);
});

Deno.test("a send queued during a delivery is caused by its own send, not the span it runs in", () => {
	// Given: a traced channel whose subscriber sends a second value on hearing the first
	const panics = definePanicRuntime();
	const { tracer, trace } = tracing({ panics });
	const { sender, receiver } = channel<number>({ panics, tracer });
	receiver.subscribe((signal) => {
		signal.inspect((n) => {
			if (n === 1) sender.send(2);
		});
	});
	const act = trace.mark("act");

	// When: the first value is sent
	sender.send(1);

	// Then: the second send is queued, and its delivery names it, though it runs inside the first send
	const [firstSent, firstDelivery, secondSent, secondDelivery] = begun(
		trace.since(act),
	);

	assertEquals(
		kinds(begun(trace.since(act))),
		["Sent", "Delivery", "Sent", "Delivery"],
		"both values should be sent and delivered, the second after the first",
	);

	assertEquals(
		secondSent?.parent,
		firstDelivery?.id,
		"the second value should be sent during the first's delivery",
	);

	assertEquals(
		[secondDelivery?.causes, secondDelivery?.parent],
		[[secondSent?.id], firstSent?.id],
		"the queued delivery should name its own send, while running in the first send's span",
	);
});

Deno.test("an untraced channel reports nothing, and a traced one opens its node first", () => {
	// Given: a recorder, and two channels, one traced
	const panics = definePanicRuntime();
	const { tracer, trace } = tracing({ panics });
	const untraced = channel<number>({ panics });
	const traced = channel<number>({ panics, tracer, label: "numbers" });

	// When: each sends a value
	untraced.sender.send(1);
	traced.sender.send(1);

	// Then: only the traced one is in the trace, opened with its label
	assertEquals(
		JSON.parse(JSON.stringify(trace.events())),
		[
			{
				id: 1,
				phase: "instant",
				causes: [],
				record: { kind: "Opened", subject: 1, label: "numbers" },
			},
			{
				id: 2,
				phase: "begin",
				causes: [],
				record: { kind: "Sent", node: 1, signal: "Next" },
			},
			{
				id: 3,
				phase: "begin",
				parent: 2,
				causes: [2],
				record: { kind: "Delivery", node: 1, signal: "Next", observers: 0 },
			},
			{
				id: 4,
				phase: "end",
				parent: 2,
				causes: [],
				record: { kind: "End", of: 3, aborted: false },
			},
			{
				id: 5,
				phase: "end",
				causes: [],
				record: { kind: "End", of: 2, aborted: false },
			},
		],
		"the trace should hold the traced channel alone, as plain data with dense ids",
	);
});

Deno.test("a span ended aborted is closed, marked aborted", () => {
	// Given: a recorder's tracer, with a span begun
	const { tracer, trace } = tracing({ panics: definePanicRuntime() });
	const span = tracer.begin({ record: Sent({ node: 1, signal: "Next" }) });

	// When: the span ends, its work having thrown
	tracer.end({ of: span, aborted: true });
	const after = trace.mark("after");

	// Then: the span ended aborted, and the next event sits in no span
	const events = trace.events();

	assertEquals(
		events.at(1)?.record,
		End({ of: span, aborted: true }),
		"the span should end, marked aborted",
	);

	assertEquals(
		events.at(-1)?.id === after && events.at(-1)?.parent === undefined,
		true,
		"the span should be closed, so a later event has no parent",
	);
});

Deno.test("ending a span that isn't the innermost one open panics, and records nothing", () => {
	// Given: a recorder's tracer, with a span open inside another
	const { tracer, trace } = tracing({ panics: definePanicRuntime() });
	const outer = tracer.begin({ record: Sent({ node: 1, signal: "Next" }) });
	tracer.begin({ record: Sent({ node: 1, signal: "Next" }) });
	const before = trace.events().length;

	// When: the outer span is ended first
	const endOuter = (): void => {
		tracer.end({ of: outer, aborted: false });
	};

	// Then: it panics with thoth/NotInnermostSpan, and the trace is unchanged
	assertThrows(
		endOuter,
		Panic,
		"innermost open",
		"ending the outer span first should panic",
	);

	assertEquals(
		trace.events().length,
		before,
		"a refused end should record nothing",
	);
});

Deno.test("mark and since slice the trace, and keep drops the oldest events", () => {
	// Given: a recorder that keeps the last two events
	const { trace } = tracing({ panics: definePanicRuntime(), keep: 2 });

	// When: three marks are made
	const first = trace.mark("first");
	trace.mark("second");
	trace.mark("third");

	// Then: the trace keeps the last two, and since reads after the first
	assertEquals(
		kinds(trace.events()),
		["Mark", "Mark"],
		"the trace should keep two events",
	);

	assertEquals(
		trace.since(first).map((event) => event.id),
		[first + 1, first + 2],
		"since should read the events after the mark",
	);
});

Deno.test("a keep that isn't a whole number of at least 1 panics", () => {
	// Given: a keep of zero
	const keep = 0;

	// When: a recorder is made with it
	const make = (): void => {
		tracing({ panics: definePanicRuntime(), keep });
	};

	// Then: it panics with thoth/InvalidKeep
	assertThrows(make, Panic, "keep was 0", "a keep of zero should panic");
});

Deno.test("a trace consumer hears nothing mid-delivery, and its own events come after, in order", () => {
	/** How many events the consumer has heard once it hears the first value's delivery begin. */
	const DELIVERY_OF_FIRST = 2;

	// Given: a traced channel whose subscriber notes when it runs, and a trace consumer that sends a second value on hearing the first's delivery
	const panics = definePanicRuntime();
	const { tracer, trace } = tracing({ panics });
	const { sender, receiver } = channel<number>({ panics, tracer });
	const heard: string[] = [];
	let inSubscriber = false;
	receiver.subscribe((signal) => {
		inSubscriber = true;
		signal.inspect((n) => void heard.push(`subscriber ${n}`));
		inSubscriber = false;
	});
	const ids: number[] = [];
	const midDelivery: boolean[] = [];
	trace.receiver().subscribe((signal) => {
		signal.inspect((event) => {
			midDelivery.push(inSubscriber);
			ids.push(event.id);
			const kind = event.record.toJSON().kind;
			heard.push(`trace ${kind}`);
			if (kind === "Delivery" && ids.length === DELIVERY_OF_FIRST) {
				sender.send(2);
			}
		});
	});

	// When: the first value is sent
	sender.send(1);

	// Then: the consumer heard the first send once it was over, and its own send's events after
	assertEquals(
		heard,
		[
			"subscriber 1",
			"trace Sent",
			"trace Delivery",
			"subscriber 2",
			"trace End",
			"trace End",
			"trace Sent",
			"trace Delivery",
			"trace End",
			"trace End",
		],
		"the consumer should hear each send after it ends, and its own send's events after the first's",
	);

	assertEquals(
		midDelivery.includes(true),
		false,
		"the consumer should never run inside a delivery",
	);

	assertEquals(
		ids,
		[...ids].sort((a, b) => a - b),
		"the consumer should hear events in the order they were recorded",
	);
});

Deno.test("a throwing trace consumer is isolated: reported, detached, and nobody else misses an event", () => {
	/** A send to a channel with no operator: its send and delivery begin, and their ends. */
	const EVENTS_PER_SEND = 4;

	// Given: a traced channel, a consumer that throws, and one that counts
	const panics = definePanicRuntime();
	const reported: unknown[] = [];
	panics.setHook(({ payload }) => void reported.push(payload));
	const { tracer, trace } = tracing({ panics });
	const { sender, receiver } = channel<number>({ panics, tracer });
	const values: number[] = [];
	receiver.subscribe((signal) => {
		signal.inspect((n) => void values.push(n));
	});
	const events = trace.receiver();
	events.subscribe(() => {
		panicWithoutCause({ message: "the consumer broke" });
	});
	let counted = 0;
	events.subscribe(() => {
		counted++;
	});

	// When: two values are sent
	sender.send(1);
	sender.send(2);

	// Then: the graph ran, the throw was reported once, and the other consumer heard every event
	assertEquals(values, [1, 2], "the traced graph should be unaffected");

	assertEquals(reported.length, 1, "the throw should be reported once");

	assertEquals(
		counted,
		EVENTS_PER_SEND * 2,
		"the other consumer should hear every event of both sends",
	);
});

Deno.test("a trace event's record is frozen all the way down, even through getStructParams", () => {
	/** The label the channel is opened with. */
	const LABEL = "numbers";

	// Given: a traced channel opened with a label
	const panics = definePanicRuntime();
	const { tracer, trace } = tracing({ panics });
	channel<number>({ panics, tracer, label: LABEL });
	const [opened] = trace.events();

	// When: the break-glass reaches the record's params, and a write to its payload is tried
	const record = opened?.record;
	const params =
		record instanceof NunRecord ? getStructParams(record) : undefined;
	const [, payload] = params?.variant ?? [];
	const tamper = (): void => {
		Reflect.set(Object(payload), "label", "TAMPERED");
	};
	tamper();

	// Then: the record, its params, its variant and its payload are frozen, and the trace still reads the label
	assertEquals(
		[record, params, params?.variant, payload].map((part) => {
			return Object.isFrozen(part);
		}),
		[true, true, true, true],
		"every part of the record should be frozen",
	);

	assertEquals(
		trace.events()[0]?.record.toJSON(),
		{ kind: "Opened", subject: 1, label: LABEL },
		"the trace should be unchanged",
	);
});

/**
 * A graph where an untraced channel's subscriber sends each value it hears
 * into a channel `tracing` traces, and a trace consumer notes, for each
 * event it hears, whether it runs inside the untraced channel's delivery.
 */
function untracedUpstream({
	scheduler,
}: {
	readonly scheduler?: VirtualScheduler;
}): {
	readonly upstream: Sender<number>;
	readonly insideUpstream: boolean[];
} {
	const panics = definePanicRuntime();
	const { tracer, trace } = tracing(
		scheduler === undefined ? { panics } : { panics, scheduler },
	);
	const upstream = channel<number>({ panics });
	const traced = channel<number>({ panics, tracer });
	traced.receiver.subscribe(() => {});
	let inUpstream = false;
	upstream.receiver.subscribe((signal) => {
		signal.inspect((n) => {
			inUpstream = true;
			traced.sender.send(n);
			inUpstream = false;
		});
	});
	const insideUpstream: boolean[] = [];
	trace.receiver().subscribe(() => {
		insideUpstream.push(inUpstream);
	});
	return { upstream: upstream.sender, insideUpstream };
}

Deno.test("quiet is per recorder: by default a consumer can run inside an untraced node's delivery", () => {
	/** A send to a traced channel with one subscriber: two begins, two ends. */
	const EVENTS_PER_SEND = 4;

	// Given: an untraced channel feeding a traced one, and a consumer of the trace
	const { upstream, insideUpstream } = untracedUpstream({});

	// When: a value goes through the untraced channel
	upstream.send(1);

	// Then: the consumer heard the traced send's events while the untraced delivery was still running
	assertEquals(
		insideUpstream,
		Array<boolean>(EVENTS_PER_SEND).fill(true),
		"the recorder is quiet once its own spans close, inside the untraced delivery",
	);
});

Deno.test("with a scheduler, a consumer hears nothing until the scheduler runs, then everything in order, inside no delivery", () => {
	/** A send to a traced channel with one subscriber: two begins, two ends. */
	const EVENTS_PER_SEND = 4;

	// Given: the same graph, its recorder given a virtual scheduler
	const scheduler = new VirtualScheduler();
	const { upstream, insideUpstream } = untracedUpstream({ scheduler });

	// When: two values go through, then the scheduler runs
	upstream.send(1);
	upstream.send(2);
	const beforeRun = insideUpstream.length;
	scheduler.run();

	// Then: the consumer heard nothing before the run, then every event, none inside a delivery
	assertEquals(beforeRun, 0, "the consumer should hear nothing before the run");

	assertEquals(
		insideUpstream,
		Array<boolean>(EVENTS_PER_SEND * 2).fill(false),
		"the consumer should hear every event of both sends, outside any delivery",
	);
});

Deno.test("with a scheduler, a consumer hears the events in the order they were recorded", () => {
	// Given: a recorder with a virtual scheduler, a traced channel, and a consumer
	const panics = definePanicRuntime();
	const scheduler = new VirtualScheduler();
	const { tracer, trace } = tracing({ panics, scheduler });
	const { sender, receiver } = channel<number>({ panics, tracer });
	receiver.subscribe(() => {});
	const act = trace.mark("act");
	const ids: number[] = [];
	trace.receiver().subscribe((signal) => {
		signal.inspect((event) => void ids.push(event.id));
	});

	// When: two values are sent, then the scheduler runs
	sender.send(1);
	sender.send(2);
	scheduler.run();

	// Then: the consumer heard each event after the mark, in order
	assertEquals(
		ids,
		trace.since(act).map((event) => event.id),
		"the consumer should hear every event in recorded order",
	);
});

Deno.test("keep holds the newest events in order as the ring wraps around, more than once", () => {
	/** How many events the recorder keeps. */
	const KEEP = 3;

	/** How many marks are made: enough to wrap the ring twice and a bit. */
	const MARKS = 8;

	// Given: a recorder that keeps three events
	const { trace } = tracing({ panics: definePanicRuntime(), keep: KEEP });

	// When: eight marks are made
	const ids = Array.from({ length: MARKS }, (_, at) => trace.mark(`${at}`));

	// Then: the trace holds the last three, oldest first, and since slices them
	assertEquals(
		trace.events().map((event) => event.id),
		ids.slice(-KEEP),
		"the trace should hold the newest events, oldest first",
	);

	assertEquals(
		trace.since(ids.at(-KEEP) ?? 0).map((event) => event.id),
		ids.slice(1 - KEEP),
		"since should read the kept events after the mark",
	);
});

Deno.test("a trace receiver whose subscriptions have all ended closes, and the recorder stops feeding it", () => {
	// Given: a traced channel, and a trace receiver with one subscriber
	const panics = definePanicRuntime();
	const { tracer, trace } = tracing({ panics });
	const { sender, receiver } = channel<number>({ panics, tracer });
	receiver.subscribe(() => {});
	const consumer = trace.receiver();
	const first = consumer.subscribe(() => {});

	// When: its subscriber leaves, someone subscribes again, and a value is sent
	first.close();
	const heard: string[] = [];
	consumer.subscribe((signal) => {
		heard.push(signal.isNext() ? "event" : "end");
	});
	sender.send(1);

	// Then: the receiver had closed, so the later subscriber heard only its end
	assertEquals(
		heard,
		["end"],
		"a later subscriber should hear only the closed receiver's end",
	);

	assertEquals(
		consumer.lifetime().phase().isEnded(),
		true,
		"the receiver should have closed once its last subscription ended",
	);
});

Deno.test("a trace receiver never subscribed is fed until it is closed", () => {
	// Given: a traced channel, and a trace receiver nobody has subscribed to yet
	const panics = definePanicRuntime();
	const { tracer, trace } = tracing({ panics });
	const { sender, receiver } = channel<number>({ panics, tracer });
	receiver.subscribe(() => {});
	const consumer = trace.receiver();
	sender.send(1);

	// When: someone subscribes, and another value is sent
	const act = trace.mark("act");
	const ids: number[] = [];
	consumer.subscribe((signal) => {
		signal.inspect((event) => void ids.push(event.id));
	});
	sender.send(2);

	// Then: it hears what is delivered after its subscribe, and none of what came before
	assertEquals(
		ids,
		trace.since(act).map((event) => event.id),
		"a receiver should hear the events delivered after its first subscribe",
	);
});

Deno.test("with a scheduler, a drain that finds a span open waits for the next quiet moment's task", () => {
	// Given: a recorder with a virtual scheduler, a consumer, and a mark that schedules a drain
	const panics = definePanicRuntime();
	const scheduler = new VirtualScheduler();
	const { tracer, trace } = tracing({ panics, scheduler });
	const { sender, receiver } = channel<number>({ panics, tracer });
	const ids: number[] = [];
	trace.receiver().subscribe((signal) => {
		signal.inspect((event) => void ids.push(event.id));
	});
	const act = trace.mark("act");
	let heardInside: number | undefined;
	receiver.subscribe(() => {
		// Runs the scheduled drain while this delivery's span is open
		scheduler.run();
		heardInside = ids.length;
	});

	// When: a value is sent, then the scheduler runs again
	sender.send(1);
	const heardAfterSend = ids.length;
	scheduler.run();

	// Then: the drain inside the delivery delivered nothing, and the next task delivered everything
	assertEquals(
		heardInside,
		0,
		"a drain that finds a span open should deliver nothing",
	);

	assertEquals(
		heardAfterSend,
		0,
		"the quiet moment after the send should schedule a task, not drain",
	);

	assertEquals(
		ids,
		[act, ...trace.since(act).map((event) => event.id)],
		"the next task should deliver every event, in order",
	);
});
