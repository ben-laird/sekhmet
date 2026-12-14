/**
 * nun's side of the trace protocol, seen through a tracer of your own: a
 * traced channel opens its node and wraps each send and delivery in a
 * span, a delivery names the send that queued it, operators report to
 * their source's tracer, and presence streams report nothing. A tracer
 * holds none of the node's work, and one that throws is reported as
 * `nun/TracerThrew` while the node finishes what it was doing.
 */

import { readIssue } from "@sekhmet/issue/issue";
import { definePanicRuntime, Panic, type PanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";
import { channel } from "@/src/channel/channel.ts";
import type { Receiver } from "@/src/receiver/main/mod.ts";
import type { NunRecordJson } from "@/src/trace-record/main/mod.ts";
import type { EventId, Tracer } from "./trace.ts";

/** One call a tracer heard: what it recorded, and how. */
interface Heard {
	readonly id: EventId;
	readonly as: "open" | "fact" | "begin" | "end";
	readonly record?: NunRecordJson;
	readonly causes?: readonly EventId[];
}

/**
 * A tracer that writes down each call, numbering subjects and events in
 * one sequence, so a test can read what a node told it.
 */
function recordingTracer(): {
	readonly tracer: Tracer;
	readonly heard: Heard[];
} {
	const heard: Heard[] = [];
	const next = (): EventId => heard.length + 1;
	const tracer: Tracer = {
		open: (describe) => {
			const id = next();
			heard.push({ id, as: "open", record: describe(id).toJSON() });
			return id;
		},
		fact: ({ record, causes = [] }) => {
			const id = next();
			heard.push({ id, as: "fact", record: record.toJSON(), causes });
			return id;
		},
		begin: ({ record, causes = [] }) => {
			const id = next();
			heard.push({ id, as: "begin", record: record.toJSON(), causes });
			return id;
		},
		end: () => {
			heard.push({ id: next(), as: "end" });
		},
	};
	return { tracer, heard };
}

Deno.test("a traced channel opens its node, and wraps each send and its delivery in spans", () => {
	// Given: a channel traced by a tracer of your own, with one subscriber
	const { tracer, heard } = recordingTracer();
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
		tracer,
		label: "numbers",
	});
	receiver.subscribe(() => {});

	// When: a value is sent, then the stream is done
	sender.send(1);
	sender.done();

	// Then: the node opened, each send holds its delivery, which names it,
	// and the end's delivery finishes the node
	assertEquals(
		heard,
		[
			{
				id: 1,
				as: "open",
				record: { kind: "Opened", subject: 1, label: "numbers" },
			},
			{
				id: 2,
				as: "begin",
				record: { kind: "Sent", node: 1, signal: "Next" },
				causes: [],
			},
			{
				id: 3,
				as: "begin",
				record: { kind: "Delivery", node: 1, signal: "Next", observers: 1 },
				causes: [2],
			},
			{ id: 4, as: "end" },
			{ id: 5, as: "end" },
			{
				id: 6,
				as: "begin",
				record: { kind: "Sent", node: 1, signal: "Ended" },
				causes: [],
			},
			{
				id: 7,
				as: "begin",
				record: { kind: "Delivery", node: 1, signal: "Ended", observers: 1 },
				causes: [6],
			},
			{
				id: 8,
				as: "fact",
				record: { kind: "Finished", node: 1 },
				causes: [],
			},
			{ id: 9, as: "end" },
			{ id: 10, as: "end" },
		],
		"the node should open itself, trace each send and its delivery, and finish",
	);
});

Deno.test("an operator reports to its source's tracer, and a presence stream reports nothing", () => {
	// Given: a traced channel, a filter over it, and a presence stream of the filter
	const { tracer, heard } = recordingTracer();
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
		tracer,
	});
	const evens = receiver.filter((n) => n % 2 === 0);
	evens.meta
		.audience()
		.presence()
		.subscribe(() => {});
	// {}
	evens.subscribe(() => {});

	// When: an even value is sent
	sender.send(2);

	// Then: two nodes opened, the channel's and the filter's, and both traced the value
	const opened = heard.filter((call) => call.as === "open");
	const delivered = heard.filter((call) => call.record?.kind === "Delivery");

	assertEquals(
		opened.map((call) => call.record),
		[
			{ kind: "Opened", subject: 1 },
			{ kind: "Opened", subject: 2, label: "filter" },
		],
		"the channel and the filter should open, and the presence stream shouldn't",
	);

	assertEquals(
		delivered.map(
			(call) => call.record?.kind === "Delivery" && call.record.node,
		),
		[1, 2],
		"the value should be delivered by the channel's node, then the filter's",
	);
});

Deno.test("a tracer is handed no work of the node's: the node delivers each value once, whatever the tracer does", () => {
	/** The value sent. */
	const VALUE = 7;

	// Given: a tracer that keeps every argument a node hands it and does nothing else
	const handed: object[] = [];
	let next = 0;
	const tracer: Tracer = {
		open: () => ++next,
		fact: (fact) => {
			handed.push(fact);
			return ++next;
		},
		begin: (begin) => {
			handed.push(begin);
			return ++next;
		},
		end: (end) => {
			handed.push(end);
		},
	};
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
		tracer,
	});
	const values: number[] = [];
	receiver.subscribe((signal) => {
		signal.inspect((n) => void values.push(n));
	});

	// When: a value is sent, then the stream is done
	sender.send(VALUE);
	sender.done();

	// Then: the value was delivered once, and nothing the tracer kept can run the node's work
	const callable = handed.flatMap((argument) => {
		return Object.values(argument).filter((field) => {
			return typeof field === "function";
		});
	});

	assertEquals(
		values,
		[VALUE],
		"the node should deliver the value once, though the tracer ran nothing",
	);

	assertEquals(
		callable,
		[],
		"no argument a tracer is handed should hold a function",
	);
});

/** The tracer members a node calls. */
type Member = "open" | "fact" | "begin" | "end";

/**
 * A tracer that throws from `member` for records of kind `kind` (any
 * kind, if left out) while `armed()` holds, and numbers its ids.
 */
function throwingTracer({
	member,
	kind,
	armed = () => true,
}: {
	readonly member: Member;
	readonly kind?: string;
	readonly armed?: () => boolean;
}): Tracer {
	let next = 0;
	const fails = (called: Member, record?: NunRecordJson): boolean => {
		return (
			armed() &&
			called === member &&
			(kind === undefined || record?.kind === kind)
		);
	};
	return {
		open: () => {
			if (fails("open")) throw new Error("open broke");
			return ++next;
		},
		fact: ({ record }) => {
			if (fails("fact", record.toJSON())) throw new Error("fact broke");
			return ++next;
		},
		begin: ({ record }) => {
			if (fails("begin", record.toJSON())) throw new Error("begin broke");
			return ++next;
		},
		end: () => {
			if (fails("end")) throw new Error("end broke");
		},
	};
}

/** A panic runtime whose reports are kept, as the codes of their issues. */
function reportingPanics(): {
	readonly panics: PanicRuntime;
	readonly codes: (string | undefined)[];
} {
	const panics = definePanicRuntime();
	const codes: (string | undefined)[] = [];
	panics.setHook(({ payload }) => {
		codes.push(
			payload instanceof Panic ? readIssue(payload.cause)?.code() : undefined,
		);
	});
	return { panics, codes };
}

/** What a subscriber hears: each value, and `"end"` for the end. */
function listen(receiver: Receiver<number>): (number | "end")[] {
	const heard: (number | "end")[] = [];
	receiver.subscribe((signal) => {
		heard.push(signal.isNext() ? signal.unwrap() : "end");
	});
	return heard;
}

/** Whether a receiver's presence stream has ended: its node finished. */
function watchFinish(receiver: Receiver<number>): () => boolean {
	let finished = false;
	receiver.meta
		.audience()
		.presence()
		.subscribe((signal) => {
			if (signal.isEnded()) finished = true;
		});
	// {}
	return () => finished;
}

Deno.test("a send whose Sent begin throws is still delivered: the end reaches the subscriber, and the throw is reported", () => {
	// Given: a traced channel whose tracer's begin throws on Sent once armed, and a subscriber
	let armed = false;
	const { panics, codes } = reportingPanics();
	const { sender, receiver } = channel<number>({
		panics,
		tracer: throwingTracer({
			member: "begin",
			kind: "Sent",
			armed: () => armed,
		}),
	});
	const heard = listen(receiver);

	// When: the stream is done while the tracer throws
	armed = true;
	sender.done();
	armed = false;

	// Then: the subscriber heard the end, the node refuses later sends, and the throw was reported once
	assertEquals(heard, ["end"], "the subscriber should hear the end");

	assertEquals(
		sender.send(1).isErr(),
		true,
		"the node should refuse a send after its end",
	);

	assertEquals(
		codes,
		["nun/TracerThrew"],
		"the tracer's throw should be reported once, as nun/TracerThrew",
	);
});

Deno.test("a delivery whose Delivery begin throws still runs, and the node finishes on its end", () => {
	// Given: a traced channel whose tracer's begin throws on every Delivery, a subscriber, and its presence
	const { panics, codes } = reportingPanics();
	const { sender, receiver } = channel<number>({
		panics,
		tracer: throwingTracer({ member: "begin", kind: "Delivery" }),
	});
	const heard = listen(receiver);
	const finished = watchFinish(receiver);

	// When: a value is sent, then the stream is done
	sender.send(1);
	sender.done();

	// Then: both were delivered, the node finished, and each throw was reported, the tracer called every time
	assertEquals(heard, [1, "end"], "the subscriber should hear every signal");

	assertEquals(
		finished(),
		true,
		"the node should finish, telling its watchers",
	);

	assertEquals(
		codes,
		["nun/TracerThrew", "nun/TracerThrew"],
		"each throwing delivery should be reported, the tracer called again after the first",
	);
});

Deno.test("a delivery after a throwing Sent begin names no send, and the next delivery names its own", () => {
	// Given: a tracer that keeps each Delivery's causes and throws from its first Sent begin
	const { panics } = reportingPanics();
	let next = 0;
	let thrown = false;
	const sends: EventId[] = [];
	const causes: (readonly EventId[])[] = [];
	const tracer: Tracer = {
		open: () => ++next,
		fact: () => ++next,
		begin: ({ record, causes: pushed = [] }) => {
			const kind = record.toJSON().kind;
			if (kind === "Sent" && !thrown) {
				thrown = true;
				throw new Error("begin broke");
			}
			const id = ++next;
			if (kind === "Sent") sends.push(id);
			if (kind === "Delivery") causes.push(pushed);
			return id;
		},
		end: () => {},
	};
	const { sender, receiver } = channel<number>({ panics, tracer });
	receiver.subscribe(() => {});

	// When: two values are sent
	sender.send(1);
	sender.send(2);

	// Then: the first delivery names no send, and the second names the second send
	assertEquals(
		causes,
		[[], sends.slice(0, 1)],
		"each delivery should name its own send, the FIFO kept in step",
	);
});

Deno.test("a throwing Finished fact doesn't escape done, and the watchers are told", () => {
	// Given: a traced channel whose tracer's fact throws on Finished, a subscriber, and its presence
	const { panics, codes } = reportingPanics();
	const { sender, receiver } = channel<number>({
		panics,
		tracer: throwingTracer({ member: "fact", kind: "Finished" }),
	});
	const heard = listen(receiver);
	const finished = watchFinish(receiver);

	// When: the stream is done
	const done = sender.done();

	// Then: done succeeded, the subscriber heard the end, the watchers were told, and the throw was reported
	assertEquals(done.isOk(), true, "done should succeed");

	assertEquals(heard, ["end"], "the subscriber should hear the end");

	assertEquals(finished(), true, "the watchers should hear the finish");

	assertEquals(codes, ["nun/TracerThrew"], "the throw should be reported once");
});

Deno.test("a throwing Linked fact doesn't escape subscribe: the operator works and detaches", () => {
	/** The value sent. */
	const VALUE = 5;

	// Given: a traced channel whose tracer's fact throws on Linked
	const { panics, codes } = reportingPanics();
	const { sender, receiver } = channel<number>({
		panics,
		tracer: throwingTracer({ member: "fact", kind: "Linked" }),
	});

	// When: a map over it is built and subscribed to, a value sent, then the map closed
	const values: number[] = [];
	const doubled = receiver.map((n) => n * 2);
	doubled.subscribe((signal) => {
		signal.inspect((n) => void values.push(n));
	});
	sender.send(VALUE);
	const attached = receiver.meta.audience().observers();
	doubled.close();

	// Then: the map heard the value, held its one place, let it go, and the throw was reported
	assertEquals(values, [VALUE * 2], "the map should deliver the value");

	assertEquals(attached, 1, "the map should hold one place on the channel");

	assertEquals(
		receiver.meta.audience().observers(),
		0,
		"closing the map should detach it from the channel",
	);

	assertEquals(codes, ["nun/TracerThrew"], "the throw should be reported once");
});

Deno.test("a tracer whose open throws leaves the node untraced, working, and reported", () => {
	// Given: a tracer whose open throws
	const { panics, codes } = reportingPanics();
	const tracer = throwingTracer({ member: "open" });

	// When: a channel is traced by it, and a value sent
	const { sender, receiver } = channel<number>({ panics, tracer });
	const heard = listen(receiver);
	sender.send(1);

	// Then: the value was delivered, and the throw reported once
	assertEquals(heard, [1], "the node should work untraced");

	assertEquals(codes, ["nun/TracerThrew"], "the throw should be reported");
});

Deno.test("a throwing end is reported each time, and the node works on", () => {
	// Given: a traced channel whose tracer's end always throws, and a subscriber
	const { panics, codes } = reportingPanics();
	const { sender, receiver } = channel<number>({
		panics,
		tracer: throwingTracer({ member: "end" }),
	});
	const heard = listen(receiver);

	// When: a value is sent
	sender.send(1);

	// Then: it was delivered, and both ends (the Delivery's, then the Sent's) were reported
	assertEquals(heard, [1], "the value should be delivered");

	assertEquals(
		codes,
		["nun/TracerThrew", "nun/TracerThrew"],
		"each throwing end should be reported",
	);
});

Deno.test("a late observer of an ended node hears the end in a Delivery span named after the end's send", () => {
	// Given: a traced channel that has ended
	const { tracer, heard } = recordingTracer();
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
		tracer,
	});
	sender.done();
	const endSent = heard.find((call) => {
		return call.record?.kind === "Sent" && call.record.signal === "Ended";
	});
	const before = heard.length;

	// When: an observer subscribes late
	const late = listen(receiver);

	// Then: it heard the end, inside a Delivery to one observer caused by the end's send
	assertEquals(late, ["end"], "the late observer should hear the end");

	assertEquals(
		heard.slice(before),
		[
			{
				id: before + 1,
				as: "begin",
				record: { kind: "Delivery", node: 1, signal: "Ended", observers: 1 },
				causes: [endSent?.id ?? 0],
			},
			{ id: before + 2, as: "end" },
		],
		"the late delivery should be traced, naming the end's send",
	);
});
